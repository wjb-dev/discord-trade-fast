// src/core/SupabaseService.js
const { createClient } = require('@supabase/supabase-js');
const logger = require('./Logger');

class SupabaseService {
    constructor() {
        this.client = null;
        this.isConnected = false;
        this.supabaseUrl = process.env.SUPABASE_URL;
        this.supabaseKey = process.env.SUPABASE_ANON_KEY;
        this.supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!this.supabaseUrl || !this.supabaseKey) {
            logger.warn('⚠️ Supabase credentials not configured', {
                hasUrl: !!this.supabaseUrl,
                hasKey: !!this.supabaseKey
            });
            return;
        }

        this.initializeClient();
    }

    /**
     * Initialize Supabase client
     */
    initializeClient() {
        try {
            this.client = createClient(this.supabaseUrl, this.supabaseKey, {
                auth: {
                    autoRefreshToken: true,
                    persistSession: false
                },
                db: {
                    schema: 'public'
                }
            });

            logger.info('🔌 Supabase client initialized', {
                url: this.supabaseUrl,
                hasServiceKey: !!this.supabaseServiceKey
            });

        } catch (error) {
            logger.error('❌ Failed to initialize Supabase client', { error: error.message });
        }
    }

    /**
     * Test connection to Supabase
     */
    async testConnection() {
        try {
            if (!this.client) {
                throw new Error('Supabase client not initialized');
            }

            // Test with a simple query
            const { data, error } = await this.client
                .from('ai_processing_logs')
                .select('count')
                .limit(1);

            if (error) {
                // Table might not exist yet, which is okay
                logger.info('🔍 Supabase connection test completed', { 
                    status: 'connected', 
                    note: 'Tables may need to be created' 
                });
            } else {
                logger.info('✅ Supabase connection test successful');
            }

            this.isConnected = true;
            return true;

        } catch (error) {
            logger.error('❌ Supabase connection test failed', { error: error.message });
            this.isConnected = false;
            return false;
        }
    }

    /**
     * Get Supabase client
     */
    getClient() {
        if (!this.client) {
            throw new Error('Supabase client not initialized');
        }
        return this.client;
    }

    /**
     * Check if connected
     */
    isConnected() {
        return this.isConnected;
    }

    /**
     * Health check
     */
    async healthCheck() {
        try {
            if (!this.isConnected) {
                return { status: 'disconnected', message: 'Supabase not connected' };
            }

            await this.testConnection();
            return { status: 'healthy', message: 'Supabase connection is healthy' };
        } catch (error) {
            return { status: 'unhealthy', message: error.message };
        }
    }

    /**
     * Create database tables if they don't exist
     */
    async createTables() {
        try {
            if (!this.client) {
                throw new Error('Supabase client not initialized');
            }

            // Note: In production, you'd use migrations
            // This is a simplified approach for development
            logger.info('🔧 Creating Supabase tables for AI processing logs...');

            // Create ai_processing_logs table
            const { error: logsError } = await this.client.rpc('create_ai_logs_table');
            if (logsError) {
                logger.warn('⚠️ Could not create ai_processing_logs table (may already exist)', { error: logsError.message });
            }

            // Create tool_usage_stats table
            const { error: toolsError } = await this.client.rpc('create_tool_usage_table');
            if (toolsError) {
                logger.warn('⚠️ Could not create tool_usage_stats table (may already exist)', { error: toolsError.message });
            }

            // Create performance_metrics table
            const { error: perfError } = await this.client.rpc('create_performance_table');
            if (perfError) {
                logger.warn('⚠️ Could not create performance_metrics table (may already exist)', { error: perfError.message });
            }

            logger.info('✅ Supabase tables setup completed');

        } catch (error) {
            logger.error('❌ Failed to create Supabase tables', { error: error.message });
        }
    }

    /**
     * Insert AI processing log
     */
    async insertAILog(logData) {
        try {
            if (!this.client || !this.isConnected) {
                throw new Error('Supabase not connected');
            }

            const { data, error } = await this.client
                .from('ai_processing_logs')
                .insert([logData])
                .select();

            if (error) {
                throw error;
            }

            return data[0];

        } catch (error) {
            logger.error('❌ Failed to insert AI log to Supabase', { error: error.message });
            throw error;
        }
    }

    /**
     * Insert multiple AI processing logs
     */
    async insertAILogs(logsData) {
        try {
            if (!this.client || !this.isConnected) {
                throw new Error('Supabase not connected');
            }

            const { data, error } = await this.client
                .from('ai_processing_logs')
                .insert(logsData)
                .select();

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logger.error('❌ Failed to insert AI logs to Supabase', { error: error.message });
            throw error;
        }
    }

    /**
     * Get AI processing statistics
     */
    async getStatistics(timeRange = '24h') {
        try {
            if (!this.client || !this.isConnected) {
                throw new Error('Supabase not connected');
            }

            const cutoffTime = new Date();
            if (timeRange === '1h') {
                cutoffTime.setHours(cutoffTime.getHours() - 1);
            } else if (timeRange === '24h') {
                cutoffTime.setDate(cutoffTime.getDate() - 1);
            } else if (timeRange === '7d') {
                cutoffTime.setDate(cutoffTime.getDate() - 7);
            } else if (timeRange === '30d') {
                cutoffTime.setDate(cutoffTime.getDate() - 30);
            }

            // Get query completion stats
            const { data: completionStats, error: completionError } = await this.client
                .from('ai_processing_logs')
                .select('*')
                .eq('type', 'query_completion')
                .gte('timestamp', cutoffTime.toISOString());

            if (completionError) throw completionError;

            // Get tool usage stats
            const { data: toolStats, error: toolError } = await this.client
                .from('ai_processing_logs')
                .select('*')
                .eq('type', 'tool_execution')
                .gte('timestamp', cutoffTime.toISOString());

            if (toolError) throw toolError;

            // Calculate statistics
            const totalQueries = completionStats.length;
            const successfulQueries = completionStats.filter(log => log.success).length;
            const failedQueries = totalQueries - successfulQueries;
            const avgProcessingTime = completionStats.length > 0 
                ? completionStats.reduce((sum, log) => sum + (log.processingtime || 0), 0) / completionStats.length 
                : 0;

            // Group tool usage by tool name
            const toolUsageMap = new Map();
            toolStats.forEach(log => {
                const toolName = log.toolname;
                if (!toolUsageMap.has(toolName)) {
                    toolUsageMap.set(toolName, {
                        toolName,
                        usageCount: 0,
                        successCount: 0,
                        totalExecutionTime: 0,
                        avgExecutionTime: 0
                    });
                }
                const tool = toolUsageMap.get(toolName);
                tool.usageCount++;
                if (log.success) tool.successCount++;
                tool.totalExecutionTime += log.executiontime || 0;
            });

            // Calculate averages
            toolUsageMap.forEach(tool => {
                tool.avgExecutionTime = tool.usageCount > 0 ? tool.totalExecutionTime / tool.usageCount : 0;
            });

            const toolStatsArray = Array.from(toolUsageMap.values())
                .sort((a, b) => b.usageCount - a.usageCount);

            return {
                timeRange,
                cutoffTime: cutoffTime.toISOString(),
                completionStats: {
                    totalQueries,
                    successfulQueries,
                    failedQueries,
                    avgProcessingTime: Math.round(avgProcessingTime)
                },
                toolStats: toolStatsArray,
                totalLogs: completionStats.length + toolStats.length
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
        try {
            if (!this.client || !this.isConnected) {
                throw new Error('Supabase not connected');
            }

            let query = this.client
                .from('ai_processing_logs')
                .select('*');

            if (criteria.queryId) {
                query = query.eq('queryid', criteria.queryId);
            }
            if (criteria.channelId) {
                query = query.eq('channelid', criteria.channelId);
            }
            if (criteria.type) {
                query = query.eq('type', criteria.type);
            }
            if (criteria.success !== undefined) {
                query = query.eq('success', criteria.success);
            }
            if (criteria.startTime) {
                query = query.gte('timestamp', criteria.startTime);
            }
            if (criteria.endTime) {
                query = query.lte('timestamp', criteria.endTime);
            }
            if (criteria.toolName) {
                query = query.contains('toolusage', { toolsUsed: [criteria.toolName] });
            }

            query = query.order('timestamp', { ascending: false });
            if (criteria.limit) {
                query = query.limit(criteria.limit);
            }

            const { data, error } = await query;

            if (error) throw error;

            return data;

        } catch (error) {
            logger.error('❌ Failed to search logs in Supabase', { error: error.message });
            throw error;
        }
    }

    /**
     * Cleanup old logs
     */
    async cleanupOldLogs(retentionDays = 30) {
        try {
            if (!this.client || !this.isConnected) {
                throw new Error('Supabase not connected');
            }

            const cutoffTime = new Date();
            cutoffTime.setDate(cutoffTime.getDate() - retentionDays);

            const { error: logsError } = await this.client
                .from('ai_processing_logs')
                .delete()
                .lt('timestamp', cutoffTime.toISOString());

            if (logsError) throw logsError;

            logger.info('🧹 Old logs cleaned up from Supabase', {
                retentionDays,
                cutoffTime: cutoffTime.toISOString()
            });

            return { success: true, cutoffTime: cutoffTime.toISOString() };

        } catch (error) {
            logger.error('❌ Failed to cleanup old logs from Supabase', { error: error.message });
            throw error;
        }
    }

    /**
     * Subscribe to real-time updates
     */
    subscribeToLogs(callback) {
        try {
            if (!this.client || !this.isConnected) {
                throw new Error('Supabase not connected');
            }

            const subscription = this.client
                .channel('ai_processing_logs')
                .on('postgres_changes', 
                    { event: 'INSERT', schema: 'public', table: 'ai_processing_logs' },
                    callback
                )
                .subscribe();

            logger.info('📡 Real-time subscription to AI processing logs started');
            return subscription;

        } catch (error) {
            logger.error('❌ Failed to subscribe to real-time logs', { error: error.message });
            throw error;
        }
    }

    /**
     * Shutdown service
     */
    async shutdown() {
        try {
            if (this.client) {
                await this.client.removeAllChannels();
                logger.info('🔌 Supabase service shutdown complete');
            }
        } catch (error) {
            logger.error('❌ Supabase shutdown failed', { error: error.message });
        }
    }
}

module.exports = SupabaseService;
