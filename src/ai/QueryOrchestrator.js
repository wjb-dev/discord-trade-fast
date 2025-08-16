/**
 * Smart Query Orchestrator for Optimized Market Data Usage
 * Implements conversational depth with progressive disclosure
 */

const logger = require('../core/Logger');

class QueryOrchestrator {
    constructor(marketDataService) {
        this.marketDataService = marketDataService;
        this.userPreferences = new Map(); // Track user interaction patterns
        this.queryCache = new Map(); // Cache recent queries for context
    }

    /**
     * Main orchestration method - determines optimal data fetching strategy
     */
    async orchestrateQuery(userQuery, userId, channelId) {
        const startTime = Date.now();
        const queryId = this.generateQueryId();

        try {
            logger.info('Starting query orchestration', { queryId, userQuery, userId });

            // Analyze query intent and complexity
            const intent = this.analyzeQueryIntent(userQuery);
            const complexity = this.determineComplexity(userQuery);
            
            // Get user interaction history for context
            const userHistory = this.getUserInteractionHistory(userId);
            
            // Determine optimal data fetching strategy
            const strategy = this.determineStrategy(intent, complexity, userHistory);
            
            // Execute the strategy with parallel processing where beneficial
            const result = await this.executeStrategy(strategy, userQuery, queryId);
            
            // Update user preferences based on this interaction
            this.updateUserPreferences(userId, intent, complexity, result);
            
            // Cache the result for potential follow-up questions
            this.cacheQueryResult(queryId, result, userQuery);
            
            const processingTime = Date.now() - startTime;
            logger.info('Query orchestration completed', { 
                queryId, 
                processingTime, 
                strategy: strategy.type,
                dataPoints: result.dataPoints 
            });

            return {
                ...result,
                metadata: {
                    queryId,
                    processingTime,
                    strategy: strategy.type,
                    dataPoints: result.dataPoints,
                    cacheStatus: result.cacheStatus
                }
            };

        } catch (error) {
            logger.error('Query orchestration failed', { 
                queryId, 
                error: error.message, 
                userQuery 
            });
            throw error;
        }
    }

    /**
     * Analyze what the user is asking for
     */
    analyzeQueryIntent(userQuery) {
        const query = userQuery.toLowerCase();
        
        // Price and basic info
        if (query.includes('price') || query.includes('quote') || query.includes('how much')) {
            return 'PRICE_QUOTE';
        }
        
        // Performance and change
        if (query.includes('change') || query.includes('performance') || query.includes('how did')) {
            return 'PERFORMANCE_ANALYSIS';
        }
        
        // Technical analysis
        if (query.includes('technical') || query.includes('indicators') || query.includes('patterns')) {
            return 'TECHNICAL_ANALYSIS';
        }
        
        // News and sentiment
        if (query.includes('news') || query.includes('sentiment') || query.includes('what happened')) {
            return 'NEWS_SENTIMENT';
        }
        
        // Comprehensive analysis
        if (query.includes('analyze') || query.includes('complete') || query.includes('full')) {
            return 'COMPREHENSIVE_ANALYSIS';
        }
        
        // Expand or go deeper
        if (query.includes('expand') || query.includes('more') || query.includes('deeper')) {
            return 'EXPAND_ANALYSIS';
        }
        
        // Default to price quote for simple queries
        return 'PRICE_QUOTE';
    }

    /**
     * Determine query complexity for resource allocation
     */
    determineComplexity(userQuery) {
        const query = userQuery.toLowerCase();
        
        // Simple queries - just basic data
        if (query.length < 20 && !query.includes('analyze') && !query.includes('technical')) {
            return 'SIMPLE';
        }
        
        // Medium complexity - some analysis
        if (query.includes('how') || query.includes('why') || query.includes('compare')) {
            return 'MEDIUM';
        }
        
        // Complex queries - comprehensive analysis
        if (query.includes('analyze') || query.includes('complete') || query.includes('full')) {
            return 'COMPLEX';
        }
        
        return 'SIMPLE';
    }

    /**
     * Determine optimal data fetching strategy
     */
    determineStrategy(intent, complexity, userHistory) {
        const baseStrategy = {
            type: 'OPTIMIZED_BATCH',
            parallelRequests: true,
            includeVolumeAnalysis: true, // Always include volume as requested
            includeNewsContext: intent === 'NEWS_SENTIMENT' || complexity === 'COMPLEX',
            includeTechnicalIndicators: intent === 'TECHNICAL_ANALYSIS' || complexity === 'COMPLEX',
            includePatterns: intent === 'TECHNICAL_ANALYSIS' || complexity === 'COMPLEX',
            responseDepth: 'CONVERSATIONAL', // Start with conversational depth
            enableProgressiveDisclosure: true
        };

        // Adjust strategy based on user history
        if (userHistory.preferredDepth === 'COMPREHENSIVE') {
            baseStrategy.responseDepth = 'COMPREHENSIVE';
            baseStrategy.includeTechnicalIndicators = true;
            baseStrategy.includePatterns = true;
        }

        // Adjust for expand requests
        if (intent === 'EXPAND_ANALYSIS') {
            baseStrategy.responseDepth = 'DETAILED';
            baseStrategy.includeTechnicalIndicators = true;
            baseStrategy.includePatterns = true;
            baseStrategy.includeNewsContext = true;
        }

        return baseStrategy;
    }

    /**
     * Execute the determined strategy with optimal data fetching
     */
    async executeStrategy(strategy, userQuery, queryId) {
        const startTime = Date.now();
        
        try {
            // Extract symbol from query
            const symbol = this.extractSymbol(userQuery);
            if (!symbol) {
                throw new Error('No valid symbol found in query');
            }

            // Determine which data to fetch based on strategy
            const dataRequests = this.buildDataRequests(strategy, symbol);
            
            // Execute requests with parallel processing where beneficial
            let results;
            if (strategy.parallelRequests && dataRequests.length > 1) {
                results = await this.executeParallelRequests(dataRequests, queryId);
            } else {
                results = await this.executeSequentialRequests(dataRequests, queryId);
            }

            // Build response based on strategy and results
            const response = this.buildOptimizedResponse(strategy, results, userQuery);
            
            const processingTime = Date.now() - startTime;
            
            return {
                ...response,
                processingTime,
                dataPoints: dataRequests.length,
                cacheStatus: this.determineCacheStatus(results)
            };

        } catch (error) {
            logger.error('Strategy execution failed', { 
                queryId, 
                strategy: strategy.type, 
                error: error.message 
            });
            throw error;
        }
    }

    /**
     * Build data requests based on strategy
     */
    buildDataRequests(strategy, symbol) {
        const requests = [];

        // Always fetch quote and volume analysis (as requested)
        requests.push({
            type: 'QUOTE_WITH_VOLUME',
            method: 'getQuote',
            params: [symbol],
            priority: 'HIGH'
        });

        // Add daily change for performance context
        requests.push({
            type: 'DAILY_CHANGE',
            method: 'getDailyChange',
            params: [symbol],
            priority: 'HIGH'
        });

        // Add technical indicators if strategy requires
        if (strategy.includeTechnicalIndicators) {
            requests.push({
                type: 'TECHNICAL_INDICATORS',
                method: 'getTechnicalIndicators',
                params: [symbol, { indicators: 'sma,rsi,atr', periods: '14,50,200', days: 30 }],
                priority: 'MEDIUM'
            });
        }

        // Add patterns if strategy requires
        if (strategy.includePatterns) {
            requests.push({
                type: 'CANDLESTICK_PATTERNS',
                method: 'getCandlestickPatterns',
                params: [symbol, { patterns: 'doji,hammer,engulfing', days: 30 }],
                priority: 'MEDIUM'
            });
        }

        // Add news context if strategy requires
        if (strategy.includeNewsContext) {
            requests.push({
                type: 'NEWS_CONTEXT',
                method: 'getNewsArticles',
                params: [{ symbols: symbol, limit: 3, include_content: false }],
                priority: 'LOW'
            });
        }

        return requests;
    }

    /**
     * Execute requests in parallel for better performance
     */
    async executeParallelRequests(requests, queryId) {
        logger.info('Executing parallel requests', { queryId, requestCount: requests.length });

        // Group by priority for optimal execution
        const highPriority = requests.filter(r => r.priority === 'HIGH');
        const mediumPriority = requests.filter(r => r.priority === 'MEDIUM');
        const lowPriority = requests.filter(r => r.priority === 'LOW');

        const results = {};

        // Execute high priority first (quote, volume, daily change)
        if (highPriority.length > 0) {
            const highResults = await Promise.allSettled(
                highPriority.map(req => this.marketDataService[req.method](...req.params))
            );
            
            highPriority.forEach((req, index) => {
                if (highResults[index].status === 'fulfilled') {
                    results[req.type] = highResults[index].value;
                } else {
                    logger.warn('High priority request failed', { 
                        queryId, 
                        type: req.type, 
                        error: highResults[index].reason?.message 
                    });
                }
            });
        }

        // Execute medium priority in parallel
        if (mediumPriority.length > 0) {
            const mediumResults = await Promise.allSettled(
                mediumPriority.map(req => this.marketDataService[req.method](...req.params))
            );
            
            mediumPriority.forEach((req, index) => {
                if (mediumResults[index].status === 'fulfilled') {
                    results[req.type] = mediumResults[index].value;
                } else {
                    logger.warn('Medium priority request failed', { 
                        queryId, 
                        type: req.type, 
                        error: mediumResults[index].reason?.message 
                    });
                }
            });
        }

        // Execute low priority in parallel
        if (lowPriority.length > 0) {
            const lowResults = await Promise.allSettled(
                lowPriority.map(req => this.marketDataService[req.method](...req.params))
            );
            
            lowPriority.forEach((req, index) => {
                if (lowResults[index].status === 'fulfilled') {
                    results[req.type] = lowResults[index].value;
                } else {
                    logger.warn('Low priority request failed', { 
                        queryId, 
                        type: req.type, 
                        error: lowResults[index].reason?.message 
                    });
                }
            });
        }

        return results;
    }

    /**
     * Execute requests sequentially (fallback)
     */
    async executeSequentialRequests(requests, queryId) {
        logger.info('Executing sequential requests', { queryId, requestCount: requests.length });

        const results = {};

        for (const req of requests) {
            try {
                const result = await this.marketDataService[req.method](...req.params);
                results[req.type] = result;
            } catch (error) {
                logger.warn('Sequential request failed', { 
                    queryId, 
                    type: req.type, 
                    error: error.message 
                });
                // Continue with other requests
            }
        }

        return results;
    }

    /**
     * Build optimized response based on strategy and results
     */
    buildOptimizedResponse(strategy, results, userQuery) {
        const symbol = this.extractSymbol(userQuery);
        
        // Build base response with essential data
        const response = {
            symbol,
            timestamp: new Date().toISOString(),
            responseDepth: strategy.responseDepth,
            data: {},
            insights: [],
            suggestions: []
        };

        // Add quote and volume data (always included)
        if (results.QUOTE_WITH_VOLUME) {
            response.data.quote = results.QUOTE_WITH_VOLUME;
            response.insights.push(this.generateQuoteInsights(results.QUOTE_WITH_VOLUME));
        }

        // Add daily change data
        if (results.DAILY_CHANGE) {
            response.data.dailyChange = results.DAILY_CHANGE;
            response.insights.push(this.generateDailyChangeInsights(results.DAILY_CHANGE));
        }

        // Add technical indicators if available
        if (results.TECHNICAL_INDICATORS) {
            response.data.technicalIndicators = results.TECHNICAL_INDICATORS;
            response.insights.push(this.generateTechnicalInsights(results.TECHNICAL_INDICATORS));
        }

        // Add patterns if available
        if (results.CANDLESTICK_PATTERNS) {
            response.data.patterns = results.CANDLESTICK_PATTERNS;
            response.insights.push(this.generatePatternInsights(results.CANDLESTICK_PATTERNS));
        }

        // Add news context if available
        if (results.NEWS_CONTEXT) {
            response.data.news = results.NEWS_CONTEXT;
            response.insights.push(this.generateNewsInsights(results.NEWS_CONTEXT));
        }

        // Generate progressive disclosure suggestions
        if (strategy.enableProgressiveDisclosure) {
            response.suggestions = this.generateProgressiveSuggestions(strategy, results);
        }

        return response;
    }

    /**
     * Generate insights for quote data
     */
    generateQuoteInsights(quoteData) {
        const insights = [];
        
        if (quoteData.quote) {
            const spread = quoteData.quote.spread;
            if (spread < 0.05) {
                insights.push('🟢 Tight spread indicates good liquidity');
            } else if (spread > 0.20) {
                insights.push('🟡 Wide spread suggests lower liquidity');
            }

            if (quoteData.quote.bid_size > quoteData.quote.ask_size * 1.5) {
                insights.push('📈 Strong buying pressure (bid size > ask size)');
            } else if (quoteData.quote.ask_size > quoteData.quote.bid_size * 1.5) {
                insights.push('📉 Potential selling pressure (ask size > bid size)');
            }
        }

        return insights;
    }

    /**
     * Generate insights for daily change data
     */
    generateDailyChangeInsights(dailyChangeData) {
        const insights = [];
        
        if (dailyChangeData.daily_change > 2) {
            insights.push('🚀 Strong positive performance today');
        } else if (dailyChangeData.daily_change < -2) {
            insights.push('📉 Significant decline today');
        }

        return insights;
    }

    /**
     * Generate insights for technical indicators
     */
    generateTechnicalInsights(technicalData) {
        const insights = [];
        
        if (technicalData.indicators?.sma) {
            const currentPrice = technicalData.current_price;
            const sma50 = technicalData.indicators.sma['50'];
            const sma200 = technicalData.indicators.sma['200'];
            
            if (currentPrice > sma50 && currentPrice > sma200) {
                insights.push('📈 Price above both 50 and 200 SMAs - bullish trend');
            } else if (currentPrice < sma50 && currentPrice < sma200) {
                insights.push('📉 Price below both 50 and 200 SMAs - bearish trend');
            }
        }

        if (technicalData.indicators?.rsi) {
            const rsi = technicalData.indicators.rsi['14'];
            if (rsi > 70) {
                insights.push('⚠️ RSI above 70 - potentially overbought');
            } else if (rsi < 30) {
                insights.push('💡 RSI below 30 - potentially oversold');
            }
        }

        return insights;
    }

    /**
     * Generate insights for patterns
     */
    generatePatternInsights(patternData) {
        const insights = [];
        
        if (patternData.patterns && patternData.patterns.length > 0) {
            const strongestPattern = patternData.patterns[0];
            insights.push(`🎯 Strongest pattern: ${strongestPattern.pattern} (${strongestPattern.signal})`);
            
            if (patternData.summary.overall_sentiment === 'bullish') {
                insights.push('🟢 Overall pattern sentiment is bullish');
            } else if (patternData.summary.overall_sentiment === 'bearish') {
                insights.push('🔴 Overall pattern sentiment is bearish');
            }
        }

        return insights;
    }

    /**
     * Generate insights for news
     */
    generateNewsInsights(newsData) {
        const insights = [];
        
        if (newsData.items && newsData.items.length > 0) {
            insights.push(`📰 ${newsData.items.length} recent news articles available`);
            
            // Analyze sentiment if we have content
            const positiveNews = newsData.items.filter(item => 
                item.headline.toLowerCase().includes('positive') || 
                item.headline.toLowerCase().includes('strong') ||
                item.headline.toLowerCase().includes('beat')
            );
            
            if (positiveNews.length > 0) {
                insights.push('🟢 Recent positive news flow detected');
            }
        }

        return insights;
    }

    /**
     * Generate progressive disclosure suggestions
     */
    generateProgressiveSuggestions(strategy, results) {
        const suggestions = [];

        // Always suggest expand for more details
        suggestions.push('💡 Say "expand" for detailed technical analysis');

        // Suggest specific areas based on available data
        if (results.TECHNICAL_INDICATORS) {
            suggestions.push('📊 Say "technical" for indicator breakdown');
        }

        if (results.CANDLESTICK_PATTERNS) {
            suggestions.push('🔍 Say "patterns" for pattern analysis');
        }

        if (results.NEWS_CONTEXT) {
            suggestions.push('📰 Say "news" for detailed news analysis');
        }

        // Suggest comprehensive analysis
        suggestions.push('🎯 Say "complete" for full market analysis');

        return suggestions;
    }

    /**
     * Extract symbol from user query
     */
    extractSymbol(userQuery) {
        // Simple symbol extraction - can be enhanced with NLP
        const symbolMatch = userQuery.match(/\b[A-Z]{1,5}\b/);
        return symbolMatch ? symbolMatch[0] : null;
    }

    /**
     * Get user interaction history for context
     */
    getUserInteractionHistory(userId) {
        const history = this.userPreferences.get(userId) || {
            preferredDepth: 'CONVERSATIONAL',
            commonQueries: [],
            lastInteraction: null
        };
        return history;
    }

    /**
     * Update user preferences based on interaction
     */
    updateUserPreferences(userId, intent, complexity, result) {
        const current = this.userPreferences.get(userId) || {};
        
        current.lastInteraction = new Date().toISOString();
        current.commonQueries = current.commonQueries || [];
        current.commonQueries.push({ intent, complexity, timestamp: new Date().toISOString() });
        
        // Keep only last 10 queries
        if (current.commonQueries.length > 10) {
            current.commonQueries = current.commonQueries.slice(-10);
        }
        
        // Determine preferred depth based on interaction patterns
        const comprehensiveQueries = current.commonQueries.filter(q => q.complexity === 'COMPLEX').length;
        if (comprehensiveQueries > 5) {
            current.preferredDepth = 'COMPREHENSIVE';
        } else if (comprehensiveQueries > 2) {
            current.preferredDepth = 'DETAILED';
        } else {
            current.preferredDepth = 'CONVERSATIONAL';
        }
        
        this.userPreferences.set(userId, current);
    }

    /**
     * Cache query result for follow-up questions
     */
    cacheQueryResult(queryId, result, userQuery) {
        this.queryCache.set(queryId, {
            result,
            userQuery,
            timestamp: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 5 * 60 * 1000) // 5 minutes
        });
        
        // Clean up expired cache entries
        this.cleanupExpiredCache();
    }

    /**
     * Clean up expired cache entries
     */
    cleanupExpiredCache() {
        const now = new Date();
        for (const [key, value] of this.queryCache.entries()) {
            if (value.expiresAt < now) {
                this.queryCache.delete(key);
            }
        }
    }

    /**
     * Determine cache status for results
     */
    determineCacheStatus(results) {
        // Simple cache status - can be enhanced with actual cache checking
        return {
            cached: false,
            freshness: 'real-time',
            source: 'primary'
        };
    }

    /**
     * Generate unique query ID
     */
    generateQueryId() {
        return `query_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}

module.exports = QueryOrchestrator;
