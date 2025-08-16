// src/core/QueryBatcher.js - Performance optimization through query batching
const logger = require('./Logger');
const constants = require('../config/constants');
const {SystemMessage, HumanMessage} = require("@langchain/core/messages");
const PromptTemplates = require('../ai/templates/PromptTemplates');
const SystemMessages = require('../ai/templates/SystemMessages');


class QueryBatcher {
    constructor(aiProcessor, options = {}) {
        this.aiProcessor = aiProcessor;
        this.promptTemplates = new PromptTemplates;
        this.systemMessages = new SystemMessages;

        // Configuration
        this.batchSize = options.batchSize || 3;
        this.batchTimeout = options.batchTimeout || 150; // ms
        this.maxWaitTime = options.maxWaitTime || 800; // ms
        this.enableBatching = options.enableBatching !== false; // Default: true

        // State management
        this.pendingQueries = [];
        this.batchTimer = null;
        this.processing = false;

        // Statistics
        this.stats = {
            batchesProcessed: 0,
            queriesBatched: 0,
            timesSaved: 0,
            cacheHits: 0,
            optimizations: 0,
            avgBatchSize: 0,
            totalProcessingTime: 0
        };

        // Performance tracking
        this.performanceMetrics = {
            lastBatchTime: 0,
            avgResponseTime: 0,
            speedImprovement: 0
        };

        logger.info('QueryBatcher initialized', {
            batchSize: this.batchSize,
            batchTimeout: this.batchTimeout,
            enableBatching: this.enableBatching
        });
    }

    /**
     * Process query through batching system or directly
     * @param {string} query - User query
     * @param {string} channelId - Discord channel ID
     * @param {string} messageId - Discord message ID
     * @param {Object} context - Request context
     * @param {Object} chatContext - Chat analysis context
     * @returns {Promise} - AI response result
     */
    async processQuery(query, channelId, messageId, context, chatContext) {
        // Skip batching if disabled or for urgent queries
        if (!this.enableBatching || this.isUrgentQuery(query, context)) {
            return await this.aiProcessor.processQuery(query, channelId, messageId, context, chatContext);
        }
        // Add to batch queue
        return new Promise((resolve, reject) => {
            const queryItem = {
                query,
                channelId,
                messageId,
                context,
                chatContext,
                resolve,
                reject,
                timestamp: Date.now(),
                urgency: this.calculateUrgency(query, context)
            };
            this.pendingQueries.push(queryItem);
            this.scheduleProcessing();
        });
    }

    /**
     * Schedule batch processing with intelligent timing
     */
    scheduleProcessing() {
        // Process immediately if batch is full or has urgent queries
        if (this.shouldProcessImmediately()) {
            this.processBatch();
            return;
        }

        // Schedule processing if not already scheduled
        if (!this.batchTimer) {
            const timeout = this.calculateOptimalTimeout();
            this.batchTimer = setTimeout(() => {
                this.processBatch();
            }, timeout);
        }
    }

    /**
     * Determine if batch should be processed immediately
     * @returns {boolean} - True if should process now
     */
    shouldProcessImmediately() {
        // Process if batch is full
        if (this.pendingQueries.length >= this.batchSize) {
            return true;
        }

        // Process if any urgent queries exist
        const hasUrgent = this.pendingQueries.some(item => item.urgency === 'high');
        if (hasUrgent) {
            return true;
        }

        // Process if oldest query is approaching max wait time
        if (this.pendingQueries.length > 0) {
            const oldestQuery = this.pendingQueries[0];
            const waitTime = Date.now() - oldestQuery.timestamp;
            if (waitTime > this.maxWaitTime * 0.8) { // 80% of max wait time
                return true;
            }
        }

        return false;
    }

    /**
     * Calculate optimal timeout based on current conditions
     * @returns {number} - Timeout in milliseconds
     */
    calculateOptimalTimeout() {
        const pendingCount = this.pendingQueries.length;

        // Shorter timeout for more pending queries
        if (pendingCount >= 2) return this.batchTimeout * 0.5;
        if (pendingCount >= 1) return this.batchTimeout * 0.75;

        return this.batchTimeout;
    }

    /**
     * Process current batch of queries
     */
    async processBatch() {
        if (this.processing || this.pendingQueries.length === 0) {
            return;
        }

        this.processing = true;
        this.clearBatchTimer();

        const startTime = Date.now();
        const batch = this.pendingQueries.splice(0, this.batchSize);

        this.stats.batchesProcessed++;
        this.stats.queriesBatched += batch.length;

        logger.debug('Processing query batch', {
            batchSize: batch.length,
            urgencies: batch.map(item => item.urgency),
            channels: [...new Set(batch.map(item => item.channelId))]
        });

        try {
            // Analyze batch for optimization opportunities
            const optimization = this.analyzeBatchOptimization(batch);

            if (optimization.canOptimize) {
                await this.processOptimizedBatch(batch, optimization);
            } else {
                await this.processStandardBatch(batch);
            }

            // Update performance metrics
            const processingTime = Date.now() - startTime;
            this.updatePerformanceMetrics(batch.length, processingTime);

        } catch (error) {
            logger.error('Batch processing failed:', error);
            // Process individually as fallback
            await this.processBatchIndividually(batch);
        } finally {
            this.processing = false;

            // Process next batch if queries are waiting
            if (this.pendingQueries.length > 0) {
                this.scheduleProcessing();
            }
        }
    }

    /**
     * Analyze batch for optimization opportunities
     * @param {Array} batch - Batch of query items
     * @returns {Object} - Optimization analysis
     */
    analyzeBatchOptimization(batch) {
        // Group by similarity
        const groups = this.groupSimilarQueries(batch);

        // Check for optimization opportunities
        const canOptimize = groups.some(group => group.length > 1);
        const similarityScore = this.calculateSimilarityScore(groups);

        return {
            canOptimize,
            groups,
            similarityScore,
            strategy: this.determineOptimizationStrategy(groups)
        };
    }

    /**
     * Group similar queries for batch optimization
     * @param {Array} batch - Batch of query items
     * @returns {Array} - Array of query groups
     */
    groupSimilarQueries(batch) {
        const groups = [];
        const processed = new Set();

        batch.forEach((item, index) => {
            if (processed.has(index)) return;

            const group = [item];
            processed.add(index);

            // Find similar queries
            for (let i = index + 1; i < batch.length; i++) {
                if (processed.has(i)) continue;

                const other = batch[i];
                if (this.areSimilarQueries(item, other)) {
                    group.push(other);
                    processed.add(i);
                }
            }

            groups.push(group);
        });

        return groups;
    }

    /**
     * Check if two queries are similar enough for optimization
     * @param {Object} item1 - First query item
     * @param {Object} item2 - Second query item
     * @returns {boolean} - True if similar
     */
    areSimilarQueries(item1, item2) {
        // Must be same channel for context optimization
        if (item1.channelId !== item2.channelId) return false;

        // Check query type similarity
        const type1 = this.getQueryType(item1.query);
        const type2 = this.getQueryType(item2.query);

        if (type1 !== type2) return false;

        // Check if queries mention same tickers
        const tickers1 = this.extractTickers(item1.query);
        const tickers2 = this.extractTickers(item2.query);

        if (tickers1.length > 0 && tickers2.length > 0) {
            const commonTickers = tickers1.filter(t => tickers2.includes(t));
            if (commonTickers.length > 0) return true;
        }

        // Check time proximity (within 5 seconds)
        const timeDiff = Math.abs(item1.timestamp - item2.timestamp);
        if (timeDiff > constants.TIME.FIVE_SECONDS) return false;

        // Check semantic similarity
        return this.calculateSemanticSimilarity(item1.query, item2.query) > 0.7;
    }

    /**
     * Process optimized batch with shared context
     * @param {Array} batch - Batch of query items
     * @param {Object} optimization - Optimization analysis
     */
    async processOptimizedBatch(batch, optimization) {
        this.stats.optimizations++;

        logger.debug('Processing optimized batch', {
            strategy: optimization.strategy,
            groups: optimization.groups.length,
            similarityScore: optimization.similarityScore
        });

        const promises = optimization.groups.map(group =>
            this.processQueryGroup(group, optimization.strategy)
        );

        await Promise.allSettled(promises);
    }

    /**
     * Process standard batch without optimization
     * @param {Array} batch - Batch of query items
     */
    async processStandardBatch(batch) {
        const promises = batch.map(item =>
            this.processSingleQuery(item)
        );

        await Promise.allSettled(promises);
    }

    /**
     * Process a group of similar queries with optimization
     * @param {Array} group - Group of similar queries
     * @param {string} strategy - Optimization strategy
     */
    async processQueryGroup(group, strategy) {
        if (group.length === 1) {
            return await this.processSingleQuery(group[0]);
        }

        switch (strategy) {
            case 'shared-context':
                return await this.processWithSharedContext(group);
            case 'batch-tools':
                return await this.processBatchedTools(group);
            case 'template-response':
                return await this.processWithTemplate(group);
            default:
                return await this.processGroupIndividually(group);
        }
    }

    /**
     * Process group with shared context optimization
     * @param {Array} group - Group of similar queries
     */
    async processWithSharedContext(group) {
        try {
            // Use first query as template
            const template = group[0];

            // Build combined context from all queries
            const combinedContext = this.combineContexts(group);

            // Process template with enhanced context
            const templateResult = await this.aiProcessor.processQuery(
                template.query,
                template.channelId,
                template.messageId,
                combinedContext,
                template.chatContext
            );

            // Adapt result for each query in group
            const adaptationPromises = group.map(item =>
                this.adaptResultForQuery(templateResult, item)
            );

            const adaptedResults = await Promise.all(adaptationPromises);

            // Resolve each query with its adapted result
            group.forEach((item, index) => {
                item.resolve(adaptedResults[index]);
            });

            this.stats.timesSaved += group.length - 1;

        } catch (error) {
            logger.warn('Shared context optimization failed, processing individually:', error.message);
            await this.processGroupIndividually(group);
        }
    }

    /**
     * Process single query item
     * @param {Object} item - Query item
     */
    async processSingleQuery(item) {
        try {
            const result = await this.aiProcessor.processQuery(
                item.query,
                item.channelId,
                item.messageId,
                item.context,
                item.chatContext
            );
            item.resolve(result);
        } catch (error) {
            item.reject(error);
        }
    }

    /**
     * Process group individually (fallback)
     * @param {Array} group - Group of queries
     */
    async processGroupIndividually(group) {
        const promises = group.map(item => this.processSingleQuery(item));
        await Promise.allSettled(promises);
    }

    /**
     * Process batch individually (fallback)
     * @param {Array} batch - Batch of queries
     */
    async processBatchIndividually(batch) {
        const promises = batch.map(item => this.processSingleQuery(item));
        await Promise.allSettled(promises);
    }

    /**
     * Combine contexts from multiple similar queries
     * @param {Array} group - Group of similar queries
     * @returns {Object} - Combined context
     */
    combineContexts(group) {
        const combined = { ...group[0].context };

        // Collect all mentioned tickers
        const allTickers = new Set();
        group.forEach(item => {
            const tickers = this.extractTickers(item.query);
            tickers.forEach(ticker => allTickers.add(ticker));

            if (item.context.symbol) allTickers.add(item.context.symbol);
        });

        if (allTickers.size > 0) {
            combined.symbols = Array.from(allTickers);
            combined.multiSymbolQuery = true;
        }

        // Mark as batched for AI to know
        combined.batchOptimized = true;
        combined.batchSize = group.length;

        return combined;
    }

    /**
     * Adapt template result for specific query
     * @param {Object} templateResult - Template result
     * @param {Object} queryItem - Specific query item
     * @returns {Object} - Adapted result
     */
    async adaptResultForQuery(templateResult, queryItem) {
        // For most cases, the template result works well
        // Could add more sophisticated adaptation here
        return {
            ...templateResult,
            adaptedFor: queryItem.query.substring(0, 50),
            batchOptimized: true,
            originalQuery: queryItem.query
        };
    }

    /**
     * Check if query is urgent and shouldn't be batched
     * @param {string} query - User query
     * @param {Object} context - Request context
     * @returns {boolean} - True if urgent
     */
    isUrgentQuery(query, context) {
        // Commands are always urgent
        if (context.command) return true;

        // Expand requests are urgent
        if (/\b(expand|elaborate|more)\b/i.test(query)) return true;

        // Price checks during market hours
        if (/\b(price|quote)\b/i.test(query) && this.isMarketHours()) return true;

        // Breaking news or urgent keywords
        return /\b(breaking|urgent|now|immediately)\b/i.test(query);


    }

    /**
     * Calculate query urgency level
     * @param {string} query - User query
     * @param {Object} context - Request context
     * @returns {string} - Urgency level
     */
    calculateUrgency(query, context) {
        if (this.isUrgentQuery(query, context)) return 'high';
        if (/\b(quick|fast|briefly)\b/i.test(query)) return 'medium';
        return 'low';
    }

    /**
     * Get query type for similarity comparison
     * @param {string} query - User query
     * @returns {string} - Query type
     */
    getQueryType(query) {
        const lower = query.toLowerCase();

        if (/\b(price|quote|cost|trading at)\b/.test(lower)) return 'price';
        if (/\b(analysis|analyze|research)\b/.test(lower)) return 'analysis';
        if (/\b(news|happened|why)\b/.test(lower)) return 'news';
        if (/\b(compare|vs|versus)\b/.test(lower)) return 'comparison';
        if (/\b(market|economy|sector)\b/.test(lower)) return 'market';
        if (/\b(expand|more|detail)\b/.test(lower)) return 'expansion';

        return 'general';
    }

    /**
     * Extract tickers from query
     * @param {string} query - User query
     * @returns {Array} - Array of ticker symbols
     */
    extractTickers(query) {
        const tickers = [];
        const patterns = [
            /\$([A-Z]{1,6})\b/g,
            /\b([A-Z]{2,5})\b(?=\s+(?:stock|shares|price|quote))/gi
        ];

        patterns.forEach(pattern => {
            let match;
            while ((match = pattern.exec(query)) !== null) {
                tickers.push(match[1].toUpperCase());
            }
        });

        return [...new Set(tickers)];
    }

    /**
     * Calculate semantic similarity between queries
     * @param {string} query1 - First query
     * @param {string} query2 - Second query
     * @returns {number} - Similarity score (0-1)
     */
    calculateSemanticSimilarity(query1, query2) {
        // Simple word-based similarity
        const words1 = new Set(query1.toLowerCase().split(/\s+/));
        const words2 = new Set(query2.toLowerCase().split(/\s+/));

        const intersection = new Set([...words1].filter(x => words2.has(x)));
        const union = new Set([...words1, ...words2]);

        return intersection.size / union.size;
    }

    /**
     * Calculate similarity score for groups
     * @param {Array} groups - Array of query groups
     * @returns {number} - Overall similarity score
     */
    calculateSimilarityScore(groups) {
        const totalItems = groups.reduce((sum, group) => sum + group.length, 0);
        const optimizableItems = groups.reduce((sum, group) =>
            sum + (group.length > 1 ? group.length : 0), 0);

        return totalItems > 0 ? optimizableItems / totalItems : 0;
    }

    /**
     * Determine optimization strategy for groups
     * @param {Array} groups - Array of query groups
     * @returns {string} - Optimization strategy
     */
    determineOptimizationStrategy(groups) {
        const hasLargeGroups = groups.some(group => group.length > 2);
        const avgGroupSize = groups.reduce((sum, group) => sum + group.length, 0) / groups.length;

        if (hasLargeGroups) return 'shared-context';
        if (avgGroupSize > 1.5) return 'batch-tools';
        return 'template-response';
    }

    /**
     * Update performance metrics
     * @param {number} batchSize - Size of processed batch
     * @param {number} processingTime - Time taken to process
     */
    updatePerformanceMetrics(batchSize, processingTime) {
        this.performanceMetrics.lastBatchTime = processingTime;

        // Update average batch size
        const totalBatches = this.stats.batchesProcessed;
        this.stats.avgBatchSize = ((this.stats.avgBatchSize * (totalBatches - 1)) + batchSize) / totalBatches;

        // Update total processing time
        this.stats.totalProcessingTime += processingTime;

        // Calculate average response time
        this.performanceMetrics.avgResponseTime = this.stats.totalProcessingTime / this.stats.queriesBatched;

        // Estimate speed improvement (conservative estimate)
        const estimatedSeparateTime = batchSize * (processingTime / batchSize * 1.3); // 30% overhead for separate processing
        this.performanceMetrics.speedImprovement = Math.max(0,
            (estimatedSeparateTime - processingTime) / estimatedSeparateTime * 100
        );
    }

    /**
     * Check if market is currently open
     * @returns {boolean} - True if market is open
     */
    isMarketHours() {
        const now = new Date();
        const hour = now.getHours();
        const day = now.getDay();
        return day >= 1 && day <= 5 && hour >= 9 && hour < 16;
    }

    /**
     * Clear batch timer
     */
    clearBatchTimer() {
        if (this.batchTimer) {
            clearTimeout(this.batchTimer);
            this.batchTimer = null;
        }
    }

    /**
     * Get query batcher statistics
     * @returns {Object} - Statistics
     */
    getStats() {
        return {
            ...this.stats,
            performanceMetrics: this.performanceMetrics,
            pendingQueries: this.pendingQueries.length,
            processing: this.processing,
            enableBatching: this.enableBatching,
            hitRate: this.stats.queriesBatched > 0 ?
                (this.stats.timesSaved / this.stats.queriesBatched * 100).toFixed(2) + '%' : '0%'
        };
    }

    /**
     * Check if messages are test content
     * @param {Array} messages - Array of messages
     * @returns {boolean} - True if test content
     */
    isTestContent(messages) {
        return messages.every(
            (msg) => msg.content.length < 10 || ['hello', 'test', 'this', 'is', 'a'].includes(msg.content.toLowerCase())
        );
    }

    /**
     * Generate trading insights from chat history
     * @param {Array} messages - Chat messages
     * @param {string} channelName - Channel name
     * @param {Object} context - Additional context
     * @returns {Object} - Insights result
     */
    async generateInsights(messages, channelName, context = {}) {
        try {
            if (messages.length === 0) {
                return {
                    success: false,
                    error: 'No messages to analyze',
                };
            }

            const chatHistory = this.formatChatHistoryForAnalysis(messages, channelName);
            const prompt = this.promptTemplates.getInsightsPrompt({
                chatHistory,
                channelName,
                context: JSON.stringify(context),
                isTestContent: this.isTestContent(messages),
            });

            const response = await this.aiProcessor.model.invoke([new SystemMessage(this.systemMessages.getSystemMessage()), new HumanMessage(prompt)]);

            return {
                success: true,
                content: response.content,
                metadata: {
                    messagesAnalyzed: messages.length,
                    timespan: {
                        start: messages[0]?.timestamp,
                        end: messages[messages.length - 1]?.timestamp,
                    },
                    channelName,
                    participants: [...new Set(messages.map((m) => m.author))].length,
                    isTestContent: this.isTestContent(messages),
                },
            };
        } catch (error) {
            logger.error('Chat insights generation failed:', error);
            return {
                success: false,
                error: 'Failed to generate chat insights. Please try again.',
            };
        }
    }

    formatChatHistoryForAnalysis(messages, channelName) {
        if (messages.length === 0) {
            return 'No relevant messages found in the specified timeframe.';
        }

        const header = `Chat History Analysis for #${channelName}
Messages: ${messages.length}
Timespan: ${messages[0].timestamp} to ${messages[messages.length - 1].timestamp}

Recent Discussion:\n`;

        const messageText = messages
            .map((msg) => {
                const time = new Date(msg.timestamp).toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                });
                return `[${time}] ${msg.author}: ${msg.content}`;
            })
            .join('\n');

        return header + messageText;
    }

    /**
     * Enable or disable batching
     * @param {boolean} enabled - Whether to enable batching
     */
    setBatchingEnabled(enabled) {
        this.enableBatching = enabled;
        logger.info(`Query batching ${enabled ? 'enabled' : 'disabled'}`);
    }

    /**
     * Graceful shutdown
     */
    async shutdown() {
        logger.info('QueryBatcher shutting down...');

        this.clearBatchTimer();

        // Process remaining queries
        if (this.pendingQueries.length > 0) {
            logger.info(`Processing ${this.pendingQueries.length} remaining queries`);
            await this.processBatch();
        }

        logger.info('QueryBatcher shutdown completed');
    }

    // Placeholder methods for advanced strategies
    async processBatchedTools(group) {
        // Advanced: Batch tool calls across similar queries
        return await this.processGroupIndividually(group);
    }

    async processWithTemplate(group) {
        // Advanced: Use template-based response generation
        return await this.processGroupIndividually(group);
    }
}

module.exports = QueryBatcher;