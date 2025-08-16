// Enhanced Query Batcher for Trading Queries
// File: src/core/EnhancedQueryBatcher.js

const logger = require('./Logger');
const constants = require('../config/constants');
const { SystemMessage, HumanMessage } = require("@langchain/core/messages");
const PromptTemplates = require('../ai/templates/PromptTemplates');
const SystemMessages = require('../ai/templates/SystemMessages');

/**
 * Enhanced Query Batcher optimized for trading-specific query patterns
 * Provides faster, more consistent response times for trading analysis requests
 */
class EnhancedQueryBatcher {
    constructor(aiProcessor, options = {}) {
        this.aiProcessor = aiProcessor;
        this.promptTemplates = new PromptTemplates();
        this.systemMessages = new SystemMessages();

        // Enhanced configuration for trading queries
        this.batchSize = options.batchSize || 5; // Increased for trading patterns
        this.batchTimeout = options.batchTimeout || 100; // Faster batching for trading
        this.maxWaitTime = options.maxWaitTime || 500; // Reduced wait time for trading
        this.enableBatching = options.enableBatching !== false;
        this.enableTradingOptimizations = options.enableTradingOptimizations !== false;
        this.enableSmartCaching = options.enableSmartCaching !== false;

        // Trading-specific configuration
        this.tradingPriorities = {
            price: 1,           // Highest priority - real-time data
            analysis: 2,        // High priority - technical analysis
            news: 3,            // Medium priority - news and events
            comparison: 4,      // Medium priority - stock comparisons
            general: 5          // Lower priority - general questions
        };

        // State management
        this.pendingQueries = [];
        this.batchTimer = null;
        this.processing = false;
        this.queryCache = new Map();
        this.patternCache = new Map();
        this.performanceCache = new Map();

        // Enhanced statistics
        this.stats = {
            batchesProcessed: 0,
            queriesBatched: 0,
            timesSaved: 0,
            cacheHits: 0,
            tradingOptimizations: 0,
            avgBatchSize: 0,
            totalProcessingTime: 0,
            tradingQueryCount: 0,
            nonTradingQueryCount: 0
        };

        // Performance tracking with trading focus
        this.performanceMetrics = {
            lastBatchTime: 0,
            avgResponseTime: 0,
            speedImprovement: 0,
            tradingQueryPerformance: {},
            cacheEfficiency: 0,
            batchOptimizationRate: 0
        };

        // Trading pattern recognition
        this.tradingPatterns = {
            priceQueries: /(\b(price|quote|cost|trading at|current|live)\b)/i,
            analysisQueries: /(\b(analysis|analyze|research|technical|fundamental|chart)\b)/i,
            newsQueries: /(\b(news|happened|why|earnings|announcement|update)\b)/i,
            comparisonQueries: /(\b(compare|vs|versus|better|worse|stronger)\b)/i,
            marketQueries: /(\b(market|economy|sector|trend|direction)\b)/i,
            riskQueries: /(\b(risk|volatility|safe|dangerous|stability)\b)/i
        };

        // Smart caching configuration
        this.cacheConfig = {
            priceDataTTL: constants.TIME.THIRTY_SECONDS,      // 30 seconds for price data
            analysisTTL: constants.TIME.FIVE_MINUTES,         // 5 minutes for analysis
            newsTTL: constants.TIME.TWO_MINUTES,              // 2 minutes for news
            patternTTL: constants.TIME.TEN_MINUTES,           // 10 minutes for patterns
            maxCacheSize: 1000,                               // Maximum cache entries
            cleanupInterval: constants.TIME.ONE_MINUTE        // Cleanup every minute
        };

        // Start cache cleanup
        this.startCacheCleanup();


    }

    /**
     * Process query with enhanced trading optimizations
     */
    async processQuery(query, channelId, messageId, context, chatContext) {
        const startTime = Date.now();
        const queryId = this.generateQueryId();

        try {
            // Check cache first for trading queries
            if (this.enableSmartCaching) {
                const cachedResult = this.getCachedResult(query, context);
                if (cachedResult) {
                    this.stats.cacheHits++;
                    logger.debug(`Cache hit for query: ${query.substring(0, 50)}...`);
                    return cachedResult;
                }
            }

            // Classify query type and priority
            const queryType = this.classifyTradingQuery(query);
            const priority = this.calculateTradingPriority(query, queryType, context);
            const isUrgent = this.isUrgentTradingQuery(query, queryType, context);

            // Skip batching for urgent trading queries
            if (!this.enableBatching || isUrgent) {
                const result = await this.aiProcessor.processQuery(query, channelId, messageId, context, chatContext);
                
                // Cache the result for future similar queries
                if (this.enableSmartCaching) {
                    this.cacheResult(query, context, result, queryType);
                }

                return result;
            }

            // Add to enhanced batch queue
            return new Promise((resolve, reject) => {
                const queryItem = {
                    id: queryId,
                    query,
                    channelId,
                    messageId,
                    context,
                    chatContext,
                    resolve,
                    reject,
                    timestamp: Date.now(),
                    queryType,
                    priority,
                    urgency: isUrgent ? 'high' : 'low',
                    estimatedComplexity: this.estimateQueryComplexity(query, queryType)
                };

                this.pendingQueries.push(queryItem);
                this.sortQueriesByPriority();
                this.scheduleProcessing();

                logger.debug(`Query queued for batching`, {
                    queryId,
                    queryType,
                    priority,
                    estimatedComplexity: queryItem.estimatedComplexity
                });
            });

        } catch (error) {
            logger.error(`Query processing failed: ${error.message}`, { queryId, query: query.substring(0, 50) });
            throw error;
        }
    }

    /**
     * Classify trading query type
     */
    classifyTradingQuery(query) {
        const lowerQuery = query.toLowerCase();

        if (this.tradingPatterns.priceQueries.test(lowerQuery)) return 'price';
        if (this.tradingPatterns.analysisQueries.test(lowerQuery)) return 'analysis';
        if (this.tradingPatterns.newsQueries.test(lowerQuery)) return 'news';
        if (this.tradingPatterns.comparisonQueries.test(lowerQuery)) return 'comparison';
        if (this.tradingPatterns.marketQueries.test(lowerQuery)) return 'market';
        if (this.tradingPatterns.riskQueries.test(lowerQuery)) return 'risk';

        return 'general';
    }

    /**
     * Calculate trading-specific priority
     */
    calculateTradingPriority(query, queryType, context) {
        let priority = this.tradingPriorities[queryType] || 5;

        // Boost priority for market hours
        if (this.isMarketHours() && queryType === 'price') {
            priority = Math.max(1, priority - 1);
        }

        // Boost priority for high-volume tickers
        const tickers = this.extractTickers(query);
        if (tickers.some(ticker => this.isHighVolumeTicker(ticker))) {
            priority = Math.max(1, priority - 1);
        }

        // Boost priority for urgent keywords
        if (/\b(breaking|urgent|now|immediately|alert)\b/i.test(query)) {
            priority = 1;
        }

        return priority;
    }

    /**
     * Check if query is urgent for trading
     */
    isUrgentTradingQuery(query, queryType, context) {
        // Commands are always urgent
        if (context.command) return true;

        // Price queries during market hours are urgent
        if (queryType === 'price' && this.isMarketHours()) return true;

        // Breaking news or urgent keywords
        if (/\b(breaking|urgent|now|immediately|alert|crash|rally)\b/i.test(query)) return true;

        // Expand requests are urgent
        if (/\b(expand|elaborate|more|detail)\b/i.test(query)) return true;

        return false;
    }

    /**
     * Estimate query complexity for optimization
     */
    estimateQueryComplexity(query, queryType) {
        let complexity = 1; // Base complexity

        // Add complexity for longer queries
        const wordCount = query.split(/\s+/).length;
        if (wordCount > 20) complexity += 2;
        else if (wordCount > 10) complexity += 1;

        // Add complexity for multiple tickers
        const tickers = this.extractTickers(query);
        if (tickers.length > 3) complexity += 2;
        else if (tickers.length > 1) complexity += 1;

        // Add complexity for technical analysis
        if (/\b(rsi|macd|bollinger|fibonacci|support|resistance|trend)\b/i.test(query)) {
            complexity += 1;
        }

        // Add complexity for comparisons
        if (queryType === 'comparison') complexity += 1;

        return Math.min(5, complexity); // Cap at 5
    }

    /**
     * Sort queries by priority for optimal processing
     */
    sortQueriesByPriority() {
        this.pendingQueries.sort((a, b) => {
            // First by priority (lower number = higher priority)
            if (a.priority !== b.priority) {
                return a.priority - b.priority;
            }

            // Then by urgency
            if (a.urgency !== b.urgency) {
                return a.urgency === 'high' ? -1 : 1;
            }

            // Then by timestamp (FIFO for same priority)
            return a.timestamp - b.timestamp;
        });
    }

    /**
     * Schedule batch processing with trading optimizations
     */
    scheduleProcessing() {
        // Process immediately if batch is full or has urgent queries
        if (this.shouldProcessImmediately()) {
            this.processBatch();
            return;
        }

        // Schedule processing with dynamic timeout
        if (!this.batchTimer) {
            const timeout = this.calculateTradingOptimalTimeout();
            this.batchTimer = setTimeout(() => {
                this.processBatch();
            }, timeout);
        }
    }

    /**
     * Calculate optimal timeout for trading queries
     */
    calculateTradingOptimalTimeout() {
        const pendingCount = this.pendingQueries.length;
        const hasHighPriority = this.pendingQueries.some(q => q.priority <= 2);
        const hasUrgent = this.pendingQueries.some(q => q.urgency === 'high');

        // Shorter timeout for high-priority or urgent queries
        if (hasUrgent) return this.batchTimeout * 0.3;
        if (hasHighPriority) return this.batchTimeout * 0.5;
        if (pendingCount >= 3) return this.batchTimeout * 0.7;

        return this.batchTimeout;
    }

    /**
     * Process batch with trading optimizations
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

        // Update trading query counts
        batch.forEach(item => {
            if (item.queryType !== 'general') {
                this.stats.tradingQueryCount++;
            } else {
                this.stats.nonTradingQueryCount++;
            }
        });

        logger.debug('Processing enhanced trading batch', {
            batchSize: batch.length,
            queryTypes: batch.map(item => item.queryType),
            priorities: batch.map(item => item.priority),
            urgencies: batch.map(item => item.urgency)
        });

        try {
            // Analyze batch for trading-specific optimizations
            const optimization = this.analyzeTradingBatchOptimization(batch);

            if (optimization.canOptimize) {
                await this.processTradingOptimizedBatch(batch, optimization);
                this.stats.tradingOptimizations++;
            } else {
                await this.processStandardBatch(batch);
            }

            // Update performance metrics
            const processingTime = Date.now() - startTime;
            this.updateTradingPerformanceMetrics(batch, processingTime);

        } catch (error) {
            logger.error('Trading batch processing failed:', error);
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
     * Analyze batch for trading-specific optimizations
     */
    analyzeTradingBatchOptimization(batch) {
        // Group by trading similarity
        const groups = this.groupTradingSimilarQueries(batch);

        // Check for trading optimization opportunities
        const canOptimize = groups.some(group => group.length > 1);
        const similarityScore = this.calculateTradingSimilarityScore(groups);
        const optimizationStrategy = this.determineTradingOptimizationStrategy(groups);

        return {
            canOptimize,
            groups,
            similarityScore,
            strategy: optimizationStrategy,
            tradingSpecific: true
        };
    }

    /**
     * Group queries by trading similarity
     */
    groupTradingSimilarQueries(batch) {
        const groups = [];
        const processed = new Set();

        batch.forEach((item, index) => {
            if (processed.has(index)) return;

            const group = [item];
            processed.add(index);

            // Find similar trading queries
            for (let i = index + 1; i < batch.length; i++) {
                if (processed.has(i)) continue;

                const other = batch[i];
                if (this.areTradingSimilarQueries(item, other)) {
                    group.push(other);
                    processed.add(i);
                }
            }

            groups.push(group);
        });

        return groups;
    }

    /**
     * Check if two queries are trading-similar
     */
    areTradingSimilarQueries(item1, item2) {
        // Must be same channel for context optimization
        if (item1.channelId !== item2.channelId) return false;

        // Must be same query type for trading optimization
        if (item1.queryType !== item2.queryType) return false;

        // Check if queries mention same tickers
        const tickers1 = this.extractTickers(item1.query);
        const tickers2 = this.extractTickers(item2.query);

        if (tickers1.length > 0 && tickers2.length > 0) {
            const commonTickers = tickers1.filter(t => tickers2.includes(t));
            if (commonTickers.length > 0) return true;
        }

        // Check time proximity (within 3 seconds for trading)
        const timeDiff = Math.abs(item1.timestamp - item2.timestamp);
        if (timeDiff > constants.TIME.THREE_SECONDS) return false;

        // Check semantic similarity with higher threshold for trading
        return this.calculateSemanticSimilarity(item1.query, item2.query) > 0.8;
    }

    /**
     * Process trading-optimized batch
     */
    async processTradingOptimizedBatch(batch, optimization) {
        logger.debug('Processing trading-optimized batch', {
            strategy: optimization.strategy,
            groups: optimization.groups.length,
            similarityScore: optimization.similarityScore
        });

        const promises = optimization.groups.map(group =>
            this.processTradingQueryGroup(group, optimization.strategy)
        );

        await Promise.allSettled(promises);
    }

    /**
     * Process trading query group with optimization
     */
    async processTradingQueryGroup(group, strategy) {
        if (group.length === 1) {
            return await this.processSingleQuery(group[0]);
        }

        switch (strategy) {
            case 'shared-trading-context':
                return await this.processWithSharedTradingContext(group);
            case 'batch-trading-tools':
                return await this.processBatchedTradingTools(group);
            case 'trading-template-response':
                return await this.processWithTradingTemplate(group);
            default:
                return await this.processGroupIndividually(group);
        }
    }

    /**
     * Process group with shared trading context
     */
    async processWithSharedTradingContext(group) {
        try {
            // Use highest priority query as template
            const template = group.reduce((best, current) => 
                current.priority < best.priority ? current : best
            );

            // Build combined trading context
            const combinedContext = this.combineTradingContexts(group);

            // Process template with enhanced trading context
            const templateResult = await this.aiProcessor.processQuery(
                template.query,
                template.channelId,
                template.messageId,
                combinedContext,
                template.chatContext
            );

            // Adapt result for each query in group
            const adaptationPromises = group.map(item =>
                this.adaptTradingResultForQuery(templateResult, item)
            );

            const adaptedResults = await Promise.all(adaptationPromises);

            // Resolve each query with its adapted result
            group.forEach((item, index) => {
                item.resolve(adaptedResults[index]);
            });

            this.stats.timesSaved += group.length - 1;

        } catch (error) {
            logger.warn('Shared trading context optimization failed, processing individually:', error.message);
            await this.processGroupIndividually(group);
        }
    }

    /**
     * Combine trading contexts from multiple similar queries
     */
    combineTradingContexts(group) {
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

        // Add trading-specific context
        combined.tradingBatchOptimized = true;
        combined.batchSize = group.length;
        combined.queryTypes = [...new Set(group.map(item => item.queryType))];
        combined.priorities = group.map(item => item.priority);

        return combined;
    }

    /**
     * Adapt trading result for specific query
     */
    async adaptTradingResultForQuery(templateResult, queryItem) {
        // Enhanced adaptation for trading queries
        const adapted = {
            ...templateResult,
            adaptedFor: queryItem.query.substring(0, 50),
            tradingBatchOptimized: true,
            originalQuery: queryItem.query,
            queryType: queryItem.queryType,
            priority: queryItem.priority
        };

        // Add trading-specific metadata
        if (queryItem.queryType === 'price') {
            adapted.dataFreshness = 'real-time';
            adapted.tradingRelevance = 'high';
        }

        return adapted;
    }

    /**
     * Smart caching for trading queries
     */
    getCachedResult(query, context) {
        const cacheKey = this.generateCacheKey(query, context);
        const cached = this.queryCache.get(cacheKey);

        if (!cached) return null;

        // Check if cache is still valid
        const age = Date.now() - cached.timestamp;
        const ttl = this.getCacheTTL(cached.queryType);

        if (age > ttl) {
            this.queryCache.delete(cacheKey);
            return null;
        }

        return cached.data;
    }

    /**
     * Cache result for future similar queries
     */
    cacheResult(query, context, result, queryType) {
        const cacheKey = this.generateCacheKey(query, context);
        
        this.queryCache.set(cacheKey, {
            data: result,
            timestamp: Date.now(),
            queryType,
            context: this.sanitizeContext(context)
        });

        // Maintain cache size
        if (this.queryCache.size > this.cacheConfig.maxCacheSize) {
            this.cleanupCache();
        }
    }

    /**
     * Generate cache key for query and context
     */
    generateCacheKey(query, context) {
        const tickers = this.extractTickers(query);
        const queryType = this.classifyTradingQuery(query);
        
        return `${queryType}:${tickers.sort().join(',')}:${this.hashContext(context)}`;
    }

    /**
     * Get cache TTL based on query type
     */
    getCacheTTL(queryType) {
        switch (queryType) {
            case 'price': return this.cacheConfig.priceDataTTL;
            case 'analysis': return this.cacheConfig.analysisTTL;
            case 'news': return this.cacheConfig.newsTTL;
            default: return this.cacheConfig.patternTTL;
        }
    }

    /**
     * Hash context for cache key
     */
    hashContext(context) {
        const relevant = {
            channelId: context.channelId,
            symbols: context.symbols,
            marketHours: this.isMarketHours()
        };
        return JSON.stringify(relevant);
    }

    /**
     * Sanitize context for caching
     */
    sanitizeContext(context) {
        return {
            channelId: context.channelId,
            symbols: context.symbols || [],
            marketHours: this.isMarketHours(),
            timestamp: Date.now()
        };
    }

    /**
     * Start cache cleanup
     */
    startCacheCleanup() {
        setInterval(() => {
            this.cleanupCache();
        }, this.cacheConfig.cleanupInterval);
    }

    /**
     * Cleanup expired cache entries
     */
    cleanupCache() {
        const now = Date.now();
        let cleaned = 0;

        for (const [key, value] of this.queryCache.entries()) {
            const ttl = this.getCacheTTL(value.queryType);
            if (now - value.timestamp > ttl) {
                this.queryCache.delete(key);
                cleaned++;
            }
        }

        if (cleaned > 0) {
            logger.debug(`Cleaned up ${cleaned} expired cache entries`);
        }
    }

    /**
     * Update trading performance metrics
     */
    updateTradingPerformanceMetrics(batch, processingTime) {
        this.performanceMetrics.lastBatchTime = processingTime;

        // Update average batch size
        const totalBatches = this.stats.batchesProcessed;
        this.stats.avgBatchSize = ((this.stats.avgBatchSize * (totalBatches - 1)) + batch.length) / totalBatches;

        // Update total processing time
        this.stats.totalProcessingTime += processingTime;

        // Calculate average response time
        this.performanceMetrics.avgResponseTime = this.stats.totalProcessingTime / this.stats.queriesBatched;

        // Calculate cache efficiency
        const totalQueries = this.stats.cacheHits + this.stats.queriesBatched;
        this.performanceMetrics.cacheEfficiency = totalQueries > 0 ? 
            (this.stats.cacheHits / totalQueries) * 100 : 0;

        // Calculate batch optimization rate
        this.performanceMetrics.batchOptimizationRate = this.stats.queriesBatched > 0 ?
            (this.stats.tradingOptimizations / this.stats.batchesProcessed) * 100 : 0;

        // Estimate speed improvement
        const estimatedSeparateTime = batch.length * (processingTime / batch.length * 1.4); // 40% overhead for trading queries
        this.performanceMetrics.speedImprovement = Math.max(0,
            (estimatedSeparateTime - processingTime) / estimatedSeparateTime * 100
        );
    }

    /**
     * Check if market is currently open
     */
    isMarketHours() {
        const now = new Date();
        const hour = now.getHours();
        const day = now.getDay();
        return day >= 1 && day <= 5 && hour >= 9 && hour < 16;
    }

    /**
     * Check if ticker is high volume (simplified)
     */
    isHighVolumeTicker(ticker) {
        const highVolumeTickers = ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'TSLA', 'SPY', 'QQQ'];
        return highVolumeTickers.includes(ticker.toUpperCase());
    }

    /**
     * Extract tickers from query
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
     */
    calculateSemanticSimilarity(query1, query2) {
        const words1 = new Set(query1.toLowerCase().split(/\s+/));
        const words2 = new Set(query2.toLowerCase().split(/\s+/));

        const intersection = new Set([...words1].filter(x => words2.has(x)));
        const union = new Set([...words1, ...words2]);

        return intersection.size / union.size;
    }

    /**
     * Calculate trading similarity score
     */
    calculateTradingSimilarityScore(groups) {
        const totalItems = groups.reduce((sum, group) => sum + group.length, 0);
        const optimizableItems = groups.reduce((sum, group) =>
            sum + (group.length > 1 ? group.length : 0), 0);

        return totalItems > 0 ? optimizableItems / totalItems : 0;
    }

    /**
     * Determine trading optimization strategy
     */
    determineTradingOptimizationStrategy(groups) {
        const hasLargeGroups = groups.some(group => group.length > 2);
        const avgGroupSize = groups.reduce((sum, group) => sum + group.length, 0) / groups.length;

        if (hasLargeGroups) return 'shared-trading-context';
        if (avgGroupSize > 1.5) return 'batch-trading-tools';
        return 'trading-template-response';
    }

    /**
     * Generate unique query ID
     */
    generateQueryId() {
        return `query_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * Get enhanced statistics
     */
    getStats() {
        return {
            ...this.stats,
            performanceMetrics: this.performanceMetrics,
            pendingQueries: this.pendingQueries.length,
            processing: this.processing,
            enableBatching: this.enableBatching,
            enableTradingOptimizations: this.enableTradingOptimizations,
            enableSmartCaching: this.enableSmartCaching,
            cacheSize: this.queryCache.size,
            hitRate: this.stats.queriesBatched > 0 ?
                (this.stats.cacheHits / (this.stats.cacheHits + this.stats.queriesBatched) * 100).toFixed(2) + '%' : '0%',
            tradingQueryPercentage: (this.stats.tradingQueryCount + this.stats.nonTradingQueryCount) > 0 ?
                (this.stats.tradingQueryCount / (this.stats.tradingQueryCount + this.stats.nonTradingQueryCount) * 100).toFixed(2) + '%' : '0%'
        };
    }

    // Additional methods for advanced trading strategies
    async processBatchedTradingTools(group) {
        // Advanced: Batch tool calls across similar trading queries
        return await this.processGroupIndividually(group);
    }

    async processWithTradingTemplate(group) {
        // Advanced: Use trading-specific template-based response generation
        return await this.processGroupIndividually(group);
    }

    // Inherit other methods from original QueryBatcher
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

    async processGroupIndividually(group) {
        const promises = group.map(item => this.processSingleQuery(item));
        await Promise.allSettled(promises);
    }

    async processStandardBatch(batch) {
        const promises = batch.map(item => this.processSingleQuery(item));
        await Promise.allSettled(promises);
    }

    async processBatchIndividually(batch) {
        const promises = batch.map(item => this.processSingleQuery(item));
        await Promise.allSettled(promises);
    }

    shouldProcessImmediately() {
        if (this.pendingQueries.length >= this.batchSize) return true;

        const hasUrgent = this.pendingQueries.some(item => item.urgency === 'high');
        if (hasUrgent) return true;

        if (this.pendingQueries.length > 0) {
            const oldestQuery = this.pendingQueries[0];
            const waitTime = Date.now() - oldestQuery.timestamp;
            if (waitTime > this.maxWaitTime * 0.8) return true;
        }

        return false;
    }

    clearBatchTimer() {
        if (this.batchTimer) {
            clearTimeout(this.batchTimer);
            this.batchTimer = null;
        }
    }

    async shutdown() {
        logger.info('Enhanced QueryBatcher shutting down...');

        this.clearBatchTimer();

        if (this.pendingQueries.length > 0) {
            logger.info(`Processing ${this.pendingQueries.length} remaining queries`);
            await this.processBatch();
        }

        logger.info('Enhanced QueryBatcher shutdown completed');
    }
}

module.exports = EnhancedQueryBatcher;
