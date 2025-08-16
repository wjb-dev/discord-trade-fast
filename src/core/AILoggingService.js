// src/core/AILoggingService.js
const logger = require('./Logger');

class AILoggingService {
    constructor(supabaseService) {
        this.supabaseService = supabaseService;
        this.isEnabled = process.env.ENABLE_SUPABASE_LOGGING === 'true';
        this.batchSize = parseInt(process.env.SUPABASE_BATCH_SIZE) || 10;
        this.batchTimeout = parseInt(process.env.SUPABASE_BATCH_TIMEOUT) || 5000;
        this.logBuffer = [];
        this.batchTimer = null;
    }

    /**
     * Log AI query processing start
     */
    async logQueryStart(queryData) {
        if (!this.isEnabled) return;

        const logEntry = {
            type: 'query_start',
            queryid: queryData.queryId,
            timestamp: new Date().toISOString(),
            query: queryData.query,
            channelid: queryData.channelId,
            messageid: queryData.messageId,
            context: queryData.context,
            chatcontext: queryData.chatContext
        };

        await this.addToBuffer(logEntry);
    }

    /**
     * Log tool workflow planning
     */
    async logToolWorkflowPlanning(workflowData) {
        if (!this.isEnabled) return;

        const logEntry = {
            type: 'tool_workflow_planning',
            queryid: workflowData.queryId,
            workflowid: workflowData.workflowId,
            timestamp: new Date().toISOString(),
            query: workflowData.query,
            strategy: workflowData.strategy,
            tools: workflowData.tools,
            context: workflowData.context
        };

        await this.addToBuffer(logEntry);
    }

    /**
     * Log tool execution
     */
    async logToolExecution(toolData) {
        if (!this.isEnabled) return;

        const logEntry = {
            type: 'tool_execution',
            queryid: toolData.queryId,
            workflowid: toolData.workflowId,
            timestamp: new Date().toISOString(),
            toolname: toolData.toolName,
            tooltype: toolData.toolType,
            args: toolData.args,
            executiontime: toolData.executionTime,
            success: toolData.success,
            resultsize: toolData.resultSize,
            error: toolData.error || null
        };

        await this.addToBuffer(logEntry);
    }

    /**
     * Log tool calling loop
     */
    async logToolCallingLoop(loopData) {
        if (!this.isEnabled) return;

        const logEntry = {
            type: 'tool_calling_loop',
            queryid: loopData.queryId,
            timestamp: new Date().toISOString(),
            hop: loopData.hop,
            maxhops: loopData.maxHops,
            toolcallcount: loopData.toolCallCount,
            totaltoolcalls: loopData.totalToolCalls,
            successfultoolcalls: loopData.successfulToolCalls,
            failedtoolcalls: loopData.failedToolCalls
        };

        await this.addToBuffer(logEntry);
    }

    /**
     * Log query completion
     */
    async logQueryCompletion(completionData) {
        if (!this.isEnabled) return;

        const logEntry = {
            type: 'query_completion',
            queryid: completionData.queryId,
            timestamp: new Date().toISOString(),
            success: completionData.success,
            resulttype: completionData.resultType,
            contentlength: completionData.contentLength,
            hasexpansion: completionData.hasExpansion,
            processingtime: completionData.processingTime,
            toolusage: completionData.toolUsage,
            toolhops: completionData.toolHops,
            quality: completionData.quality
        };

        await this.addToBuffer(logEntry);
    }

    /**
     * Log error
     */
    async logError(errorData) {
        if (!this.isEnabled) return;

        const logEntry = {
            type: 'error',
            queryId: errorData.queryId,
            timestamp: new Date().toISOString(),
            error: errorData.error,
            stack: errorData.stack,
            context: errorData.context,
            query: errorData.query
        };

        await this.addToBuffer(logEntry);
    }

    /**
     * Add log entry to buffer and flush if needed
     */
    async addToBuffer(logEntry) {
        try {
            this.logBuffer.push(logEntry);

            // Flush if buffer is full
            if (this.logBuffer.length >= this.batchSize) {
                await this.flushBuffer();
            } else if (!this.batchTimer) {
                // Set timer for batch timeout
                this.batchTimer = setTimeout(() => {
                    this.flushBuffer();
                }, this.batchTimeout);
            }
        } catch (error) {
            logger.error('❌ Failed to add log to buffer', { error: error.message });
        }
    }

    /**
     * Flush log buffer to Supabase
     */
    async flushBuffer() {
        if (this.logBuffer.length === 0) return;

        try {
            // Clear timer
            if (this.batchTimer) {
                clearTimeout(this.batchTimer);
                this.batchTimer = null;
            }

            const logsToFlush = [...this.logBuffer];
            this.logBuffer = [];

            if (!this.supabaseService || !this.supabaseService.isConnected) {
                logger.warn('⚠️ Supabase not connected, logs will be lost', {
                    logCount: logsToFlush.length
                });
                return;
            }

            // Insert all logs to Supabase
            const insertedLogs = await this.supabaseService.insertAILogs(logsToFlush);

            logger.debug('📊 Logs flushed to Supabase', {
                totalLogs: logsToFlush.length,
                insertedLogs: insertedLogs?.length || 0
            });

        } catch (error) {
            logger.error('❌ Failed to flush logs to Supabase', {
                error: error.message,
                logCount: this.logBuffer.length
            });
            
            // Put logs back in buffer to retry later
            if (typeof logsToFlush !== 'undefined') {
                this.logBuffer.unshift(...logsToFlush);
            }
        }
    }

    /**
     * Get AI processing statistics
     */
    async getStatistics(timeRange = '24h') {
        if (!this.supabaseService || !this.supabaseService.isConnected) {
            throw new Error('Supabase not connected');
        }

        try {
            const stats = await this.supabaseService.getStatistics(timeRange);
            return {
                ...stats,
                totalLogs: this.logBuffer.length
            };
        } catch (error) {
            logger.error('❌ Failed to get statistics from Supabase', { error: error.message });
            throw error;
        }
    }

    /**
     * Search logs by criteria
     */
    async searchLogs(criteria = {}) {
        if (!this.supabaseService || !this.supabaseService.isConnected) {
            throw new Error('Supabase not connected');
        }

        try {
            const logs = await this.supabaseService.searchLogs(criteria);
            return logs;
        } catch (error) {
            logger.error('❌ Failed to search logs in Supabase', { error: error.message });
            throw error;
        }
    }

    /**
     * Cleanup old logs
     */
    async cleanupOldLogs(retentionDays = 30) {
        if (!this.supabaseService || !this.supabaseService.isConnected) {
            throw new Error('Supabase not connected');
        }

        try {
            const result = await this.supabaseService.cleanupOldLogs(retentionDays);
            return result;
        } catch (error) {
            logger.error('❌ Failed to cleanup old logs', { error: error.message });
            throw error;
        }
    }

    /**
     * Subscribe to real-time log updates
     */
    subscribeToLogs(callback) {
        if (!this.supabaseService || !this.supabaseService.isConnected) {
            throw new Error('Supabase not connected');
        }

        try {
            const subscription = this.supabaseService.subscribeToLogs(callback);
            return subscription;
        } catch (error) {
            logger.error('❌ Failed to subscribe to real-time logs', { error: error.message });
            throw error;
        }
    }

    /**
     * Force flush buffer
     */
    async forceFlush() {
        await this.flushBuffer();
    }

    /**
     * Shutdown service
     */
    async shutdown() {
        await this.forceFlush();
        logger.info('🛑 AI Logging Service shutdown complete');
    }
}

module.exports = AILoggingService;
