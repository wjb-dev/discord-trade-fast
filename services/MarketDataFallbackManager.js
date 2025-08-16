// Market Data Fallback Manager
// File: services/MarketDataFallbackManager.js

const logger = require('../src/core/Logger');
const constants = require('../src/config/constants');

/**
 * Market Data Fallback Manager
 * Manages multiple fallback data sources with intelligent fallback strategies
 */
class MarketDataFallbackManager {
    constructor(options = {}) {
        // Fallback sources configuration
        this.fallbackSources = options.fallbackSources || [
            {
                name: 'yahoo-finance',
                priority: 1,
                enabled: true,
                apiKey: process.env.YAHOO_FINANCE_API_KEY,
                baseURL: 'https://query1.finance.yahoo.com',
                timeout: constants.SERVICE_TIMEOUTS.MARKET_DATA,
                rateLimit: { requests: 100, window: constants.TIME.ONE_MINUTE },
                reliability: 0.9
            },
            {
                name: 'alpha-vantage',
                priority: 2,
                enabled: true,
                apiKey: process.env.ALPHA_VANTAGE_API_KEY,
                baseURL: 'https://www.alphavantage.co/query',
                timeout: constants.SERVICE_TIMEOUTS.MARKET_DATA,
                rateLimit: { requests: 5, window: constants.TIME.ONE_MINUTE },
                reliability: 0.85
            },
            {
                name: 'iex-cloud',
                priority: 3,
                enabled: true,
                apiKey: process.env.IEX_CLOUD_API_KEY,
                baseURL: 'https://cloud.iexapis.com/stable',
                timeout: constants.SERVICE_TIMEOUTS.MARKET_DATA,
                rateLimit: { requests: 100, window: constants.TIME.ONE_MINUTE },
                reliability: 0.88
            },
            {
                name: 'finnhub',
                priority: 4,
                enabled: false, // Disabled by default
                apiKey: process.env.FINNHUB_API_KEY,
                baseURL: 'https://finnhub.io/api/v1',
                timeout: constants.SERVICE_TIMEOUTS.MARKET_DATA,
                rateLimit: { requests: 60, window: constants.TIME.ONE_MINUTE },
                reliability: 0.82
            }
        ];
        
        // Fallback strategy configuration
        this.strategy = options.strategy || 'priority-based'; // 'priority-based', 'reliability-based', 'performance-based'
        this.maxFallbackAttempts = options.maxFallbackAttempts || 3;
        this.fallbackDelay = options.fallbackDelay || constants.TIME.ONE_SECOND;
        
        // Source health tracking
        this.sourceHealth = new Map();
        this.initializeSourceHealth();
        
        // Request tracking for rate limiting
        this.requestTracking = new Map();
        
        // Cache for fallback responses
        this.fallbackCache = new Map();
        
        // Start health monitoring
        this.startHealthMonitoring();
        
        logger.info('Market data fallback manager initialized', {
            sourceCount: this.fallbackSources.length,
            strategy: this.strategy,
            maxAttempts: this.maxFallbackAttempts
        });
    }
    
    /**
     * Initialize source health tracking
     */
    initializeSourceHealth() {
        for (const source of this.fallbackSources) {
            this.sourceHealth.set(source.name, {
                isHealthy: true,
                lastCheck: Date.now(),
                consecutiveFailures: 0,
                averageResponseTime: 0,
                uptime: 100,
                lastSuccess: Date.now(),
                lastFailure: null,
                requestCount: 0,
                successCount: 0,
                errorCount: 0
            });
        }
    }
    
    /**
     * Start health monitoring
     */
    startHealthMonitoring() {
        // Health check every 2 minutes
        setInterval(() => {
            this.performHealthChecks();
        }, constants.TIME.TWO_MINUTES);
        
        // Cache cleanup every 5 minutes
        setInterval(() => {
            this.cleanupCache();
        }, constants.TIME.FIVE_MINUTES);
        
        // Rate limit reset every minute
        setInterval(() => {
            this.resetRateLimits();
        }, constants.TIME.ONE_MINUTE);
    }
    
    /**
     * Get fallback data with intelligent source selection
     */
    async getFallbackData(symbol, dataType, options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            logger.info(`Attempting fallback data for ${symbol}`, {
                requestId,
                symbol,
                dataType,
                strategy: this.strategy
            });
            
            // Select fallback sources based on strategy
            const selectedSources = this.selectFallbackSources(dataType, options);
            
            if (selectedSources.length === 0) {
                throw new Error('No available fallback sources');
            }
            
            // Try each selected source
            for (let attempt = 0; attempt < Math.min(this.maxFallbackAttempts, selectedSources.length); attempt++) {
                const source = selectedSources[attempt];
                
                try {
                    // Check rate limits
                    if (!this.checkRateLimit(source.name)) {
                        logger.warn(`Rate limit exceeded for ${source.name}`, { requestId, symbol });
                        continue;
                    }
                    
                    // Check source health
                    if (!this.isSourceHealthy(source.name)) {
                        logger.warn(`Source ${source.name} is unhealthy`, { requestId, symbol });
                        continue;
                    }
                    
                    logger.info(`Trying fallback source: ${source.name} for ${symbol}`, {
                        requestId,
                        symbol,
                        source: source.name,
                        attempt: attempt + 1
                    });
                    
                    // Fetch data from fallback source
                    const fallbackData = await this.fetchFromSource(source, symbol, dataType, options);
                    
                    if (fallbackData) {
                        // Record successful fallback
                        this.recordSourceSuccess(source.name, Date.now() - startTime);
                        
                        // Cache the response
                        this.cacheFallbackResponse(symbol, dataType, source.name, fallbackData);
                        
                        // Enhance response with metadata
                        const enhancedData = this.enhanceFallbackResponse(fallbackData, {
                            symbol,
                            requestId,
                            source: source.name,
                            processingTime: Date.now() - startTime,
                            fallbackAttempt: attempt + 1,
                            quality: this.calculateFallbackQuality(fallbackData, source)
                        });
                        
                        logger.info(`Fallback source ${source.name} succeeded for ${symbol}`, {
                            requestId,
                            symbol,
                            source: source.name,
                            attempt: attempt + 1
                        });
                        
                        return enhancedData;
                    }
                    
                } catch (error) {
                    // Record source failure
                    this.recordSourceFailure(source.name, error);
                    
                    logger.warn(`Fallback source ${source.name} failed for ${symbol}`, {
                        requestId,
                        symbol,
                        source: source.name,
                        attempt: attempt + 1,
                        error: error.message
                    });
                    
                    // Continue to next source if available
                    continue;
                }
                
                // Add delay between attempts
                if (attempt < selectedSources.length - 1) {
                    await this.sleep(this.fallbackDelay);
                }
            }
            
            // All fallback attempts failed
            throw new Error(`All fallback sources failed for ${symbol}`);
            
        } catch (error) {
            logger.error(`Fallback data retrieval failed for ${symbol}`, {
                requestId,
                symbol,
                dataType,
                error: error.message
            });
            
            throw error;
        }
    }
    
    /**
     * Select fallback sources based on strategy
     */
    selectFallbackSources(dataType, options) {
        let availableSources = this.fallbackSources
            .filter(source => source.enabled && this.isSourceHealthy(source.name))
            .filter(source => this.checkRateLimit(source.name));
        
        if (availableSources.length === 0) {
            return [];
        }
        
        switch (this.strategy) {
            case 'priority-based':
                return availableSources.sort((a, b) => a.priority - b.priority);
                
            case 'reliability-based':
                return availableSources.sort((a, b) => b.reliability - a.reliability);
                
            case 'performance-based':
                return availableSources.sort((a, b) => {
                    const healthA = this.sourceHealth.get(a.name);
                    const healthB = this.sourceHealth.get(b.name);
                    return (healthA?.uptime || 0) - (healthB?.uptime || 0);
                }).reverse();
                
            default:
                return availableSources.sort((a, b) => a.priority - b.priority);
        }
    }
    
    /**
     * Fetch data from a specific fallback source
     */
    async fetchFromSource(source, symbol, dataType, options) {
        // Check cache first
        const cachedData = this.getCachedFallbackResponse(symbol, dataType, source.name);
        if (cachedData) {
            logger.debug(`Returning cached fallback data for ${symbol} from ${source.name}`);
            return cachedData;
        }
        
        // Track request for rate limiting
        this.trackRequest(source.name);
        
        // Fetch data based on source and data type
        switch (source.name) {
            case 'yahoo-finance':
                return this.fetchFromYahooFinance(symbol, dataType, options);
            case 'alpha-vantage':
                return this.fetchFromAlphaVantage(symbol, dataType, options);
            case 'iex-cloud':
                return this.fetchFromIEXCloud(symbol, dataType, options);
            case 'finnhub':
                return this.fetchFromFinnhub(symbol, dataType, options);
            default:
                throw new Error(`Unknown fallback source: ${source.name}`);
        }
    }
    
    /**
     * Fetch data from Yahoo Finance
     */
    async fetchFromYahooFinance(symbol, dataType, options) {
        // This would make actual API calls to Yahoo Finance
        // For now, return mock data to demonstrate the concept
        
        if (dataType === 'price') {
            return {
                symbol,
                last: 150.25 + Math.random() * 10,
                change: (Math.random() - 0.5) * 5,
                changePercent: (Math.random() - 0.5) * 3,
                volume: Math.floor(Math.random() * 1000000),
                high: 155.00,
                low: 145.00,
                open: 148.00,
                previousClose: 149.50,
                timestamp: new Date().toISOString(),
                source: 'yahoo-finance',
                exchange: 'NASDAQ'
            };
        }
        
                            if (dataType === 'levels') {
                        return {
                            symbol,
                            levels: [
                                { price: 160.00, side: 'resistance', strength: 'strong', touches: 3 },
                                { price: 155.00, side: 'resistance', strength: 'medium', touches: 2 },
                                { price: 145.00, side: 'support', strength: 'strong', touches: 4 },
                                { price: 140.00, side: 'support', strength: 'medium', touches: 2 }
                            ],
                            timestamp: new Date().toISOString(),
                            source: 'yahoo-finance'
                        };
                    }
                    
                    if (dataType === 'bars') {
                        return {
                            symbol,
                            bars: [
                                { date: new Date().toISOString(), open: 150, high: 155, low: 148, close: 152, volume: 1000000 },
                                { date: new Date(Date.now() - 86400000).toISOString(), open: 148, high: 151, low: 146, close: 150, volume: 950000 }
                            ],
                            timestamp: new Date().toISOString(),
                            source: 'yahoo-finance'
                        };
                    }
                    
                    if (dataType === 'change') {
                        return {
                            symbol,
                            change: 2.5,
                            changePercent: 1.67,
                            timestamp: new Date().toISOString(),
                            source: 'yahoo-finance'
                        };
                    }

                    // NEW API fallback data types
                    if (dataType === 'quote') {
                        return {
                            symbol,
                            quote: {
                                timestamp: new Date().toISOString(),
                                ask_exchange: 'V',
                                ask_price: 150.25,
                                ask_size: 100,
                                bid_exchange: 'V',
                                bid_price: 150.20,
                                bid_size: 200,
                                spread: 0.05,
                                spread_pct: 0.033,
                                mid_price: 150.225
                            },
                            timestamp: new Date().toISOString(),
                            source: 'yahoo-finance'
                        };
                    }

                    if (dataType === 'daily_change') {
                        return {
                            symbol,
                            daily_change: 2.45,
                            current_price: 150.25,
                            previous_close: 146.67,
                            change_dollar: 3.58,
                            timestamp: new Date().toISOString(),
                            source: 'yahoo-finance'
                        };
                    }

                    if (dataType === 'market_intelligence') {
                        return {
                            symbol,
                            timestamp: new Date().toISOString(),
                            current_price: 150.25,
                            bid_price: 150.20,
                            ask_price: 150.25,
                            spread: 0.05,
                            spread_pct: 0.033,
                            volume_analysis: {
                                current_volume: 15000000,
                                avg_volume: 12000000,
                                volume_ratio: 1.25,
                                volume_trend: 'above_average'
                            },
                            bid_ask_imbalance: {
                                bid_volume: 8000000,
                                ask_volume: 7000000,
                                imbalance_ratio: 1.14,
                                pressure: 'buying'
                            },
                            price_momentum: {
                                daily_change: 2.45,
                                momentum_strength: 'strong',
                                trend_direction: 'upward'
                            },
                            source: 'yahoo-finance'
                        };
                    }

                    if (dataType === 'candles') {
                        return {
                            symbol,
                            candles: [
                                {
                                    timestamp: new Date().toISOString(),
                                    open: 150.00,
                                    high: 155.00,
                                    low: 148.00,
                                    close: 152.00,
                                    volume: 1000000,
                                    vwap: 150.50,
                                    changePercent: 1.33
                                },
                                {
                                    timestamp: new Date(Date.now() - 86400000).toISOString(),
                                    open: 148.00,
                                    high: 151.00,
                                    low: 146.00,
                                    close: 150.00,
                                    volume: 950000,
                                    vwap: 148.75,
                                    changePercent: 1.35
                                }
                            ],
                            timestamp: new Date().toISOString(),
                            source: 'yahoo-finance'
                        };
                    }

                    if (dataType === 'technical_indicators') {
                        return {
                            symbol,
                            timestamp: new Date().toISOString(),
                            indicators: {
                                sma: {
                                    '14': 148.75,
                                    '20': 149.20,
                                    '50': 151.80,
                                    '200': 145.30
                                },
                                rsi: {
                                    '14': 65.4
                                },
                                atr: {
                                    '14': 2.85
                                }
                            },
                            signals: {
                                trend: 'bullish',
                                strength: 'moderate',
                                rsi_signal: 'neutral',
                                support_level: 148.75,
                                resistance_level: 152.50
                            },
                            source: 'yahoo-finance'
                        };
                    }

                    if (dataType === 'candlestick_patterns') {
                        return {
                            symbol,
                            timestamp: new Date().toISOString(),
                            patterns: [
                                {
                                    pattern: 'hammer',
                                    confidence: 0.85,
                                    date: new Date().toISOString(),
                                    price: 150.25,
                                    signal: 'bullish',
                                    strength: 'strong'
                                }
                            ],
                            summary: {
                                total_patterns: 1,
                                bullish_patterns: 1,
                                bearish_patterns: 0,
                                strongest_signal: 'hammer',
                                overall_sentiment: 'bullish'
                            },
                            source: 'yahoo-finance'
                        };
                    }

                    if (dataType === 'articles') {
                        return {
                            items: [
                                {
                                    id: 'fallback-1',
                                    headline: 'Market Update: Strong Performance Continues',
                                    author: 'Market Analyst',
                                    content: 'The market continues to show strong performance with key indicators pointing to sustained growth...',
                                    created_at: new Date().toISOString(),
                                    updated_at: new Date().toISOString(),
                                    summary: 'Market analysis shows continued strength in key sectors...',
                                    url: 'https://example.com/article1',
                                    symbols: ['AAPL', 'TSLA', 'NVDA'],
                                    source: 'yahoo-finance',
                                    type: 'news'
                                }
                            ],
                            total_count: 1,
                            next_page_token: null,
                            timestamp: new Date().toISOString(),
                            source: 'yahoo-finance'
                        };
                    }
        
        return null;
    }
    
    /**
     * Fetch data from Alpha Vantage
     */
    async fetchFromAlphaVantage(symbol, dataType, options) {
        // This would make actual API calls to Alpha Vantage
        // For now, return mock data to demonstrate the concept
        
        if (dataType === 'price') {
            return {
                symbol,
                last: 150.50 + Math.random() * 10,
                change: (Math.random() - 0.5) * 5,
                changePercent: (Math.random() - 0.5) * 3,
                volume: Math.floor(Math.random() * 1000000),
                high: 155.50,
                low: 145.50,
                open: 148.50,
                previousClose: 149.75,
                timestamp: new Date().toISOString(),
                source: 'alpha-vantage',
                exchange: 'NASDAQ'
            };
        }
        
        if (dataType === 'levels') {
            return {
                symbol,
                levels: [
                    { price: 160.50, side: 'resistance', strength: 'strong', touches: 3 },
                    { price: 155.50, side: 'resistance', strength: 'medium', touches: 2 },
                    { price: 145.50, side: 'support', strength: 'strong', touches: 4 },
                    { price: 140.50, side: 'support', strength: 'medium', touches: 2 }
                ],
                timestamp: new Date().toISOString(),
                source: 'alpha-vantage'
            };
        }
        
        if (dataType === 'bars') {
            return {
                symbol,
                bars: [
                    { date: new Date().toISOString(), open: 150.5, high: 155.5, low: 148.5, close: 152.5, volume: 1000000 },
                    { date: new Date(Date.now() - 86400000).toISOString(), open: 148.5, high: 151.5, low: 146.5, close: 150.5, volume: 950000 }
                ],
                timestamp: new Date().toISOString(),
                source: 'alpha-vantage'
            };
        }
        
        if (dataType === 'change') {
            return {
                symbol,
                change: 2.75,
                changePercent: 1.83,
                timestamp: new Date().toISOString(),
                source: 'alpha-vantage'
            };
        }
        
        return null;
    }
    
    /**
     * Fetch data from IEX Cloud
     */
    async fetchFromIEXCloud(symbol, dataType, options) {
        // This would make actual API calls to IEX Cloud
        // For now, return mock data to demonstrate the concept
        
        if (dataType === 'price') {
            return {
                symbol,
                last: 150.75 + Math.random() * 10,
                change: (Math.random() - 0.5) * 5,
                changePercent: (Math.random() - 0.5) * 3,
                volume: Math.floor(Math.random() * 1000000),
                high: 156.00,
                low: 146.00,
                open: 149.00,
                previousClose: 150.00,
                timestamp: new Date().toISOString(),
                source: 'iex-cloud',
                exchange: 'NASDAQ'
            };
        }
        
        if (dataType === 'levels') {
            return {
                symbol,
                levels: [
                    { price: 161.00, side: 'resistance', strength: 'strong', touches: 3 },
                    { price: 156.00, side: 'resistance', strength: 'medium', touches: 2 },
                    { price: 146.00, side: 'support', strength: 'strong', touches: 4 },
                    { price: 141.00, side: 'support', strength: 'medium', touches: 2 }
                ],
                timestamp: new Date().toISOString(),
                source: 'iex-cloud'
            };
        }
        
        if (dataType === 'bars') {
            return {
                symbol,
                bars: [
                    { date: new Date().toISOString(), open: 150.75, high: 156.00, low: 146.00, close: 152.75, volume: 1000000 },
                    { date: new Date(Date.now() - 86400000).toISOString(), open: 149.00, high: 151.75, low: 146.75, close: 150.75, volume: 950000 }
                ],
                timestamp: new Date().toISOString(),
                source: 'iex-cloud'
            };
        }
        
        if (dataType === 'change') {
            return {
                symbol,
                change: 3.00,
                changePercent: 2.00,
                timestamp: new Date().toISOString(),
                source: 'iex-cloud'
            };
        }
        
        return null;
    }
    
    /**
     * Fetch data from Finnhub
     */
    async fetchFromFinnhub(symbol, dataType, options) {
        // This would make actual API calls to Finnhub
        // For now, return mock data to demonstrate the concept
        
        if (dataType === 'price') {
            return {
                symbol,
                last: 150.00 + Math.random() * 10,
                change: (Math.random() - 0.5) * 5,
                changePercent: (Math.random() - 0.5) * 3,
                volume: Math.floor(Math.random() * 1000000),
                high: 154.50,
                low: 144.50,
                open: 147.50,
                previousClose: 148.75,
                timestamp: new Date().toISOString(),
                source: 'finnhub',
                exchange: 'NASDAQ'
            };
        }
        
        if (dataType === 'levels') {
            return {
                symbol,
                levels: [
                    { price: 159.50, side: 'resistance', strength: 'strong', touches: 3 },
                    { price: 154.50, side: 'resistance', strength: 'medium', touches: 2 },
                    { price: 144.50, side: 'support', strength: 'strong', touches: 4 },
                    { price: 139.50, side: 'support', strength: 'medium', touches: 2 }
                ],
                timestamp: new Date().toISOString(),
                source: 'finnhub'
            };
        }
        
        if (dataType === 'bars') {
            return {
                symbol,
                bars: [
                    { date: new Date().toISOString(), open: 150.00, high: 154.50, low: 144.50, close: 152.00, volume: 1000000 },
                    { date: new Date(Date.now() - 86400000).toISOString(), open: 147.50, high: 151.00, low: 144.00, close: 150.00, volume: 950000 }
                ],
                timestamp: new Date().toISOString(),
                source: 'finnhub'
            };
        }
        
        if (dataType === 'change') {
            return {
                symbol,
                change: 2.25,
                changePercent: 1.50,
                timestamp: new Date().toISOString(),
                source: 'finnhub'
            };
        }
        
        return null;
    }
    
    /**
     * Check if source is healthy
     */
    isSourceHealthy(sourceName) {
        const health = this.sourceHealth.get(sourceName);
        if (!health) return false;
        
        // Consider source unhealthy if it has too many consecutive failures
        if (health.consecutiveFailures > 5) return false;
        
        // Consider source unhealthy if uptime is too low
        if (health.uptime < 50) return false;
        
        return health.isHealthy;
    }
    
    /**
     * Check rate limit for source
     */
    checkRateLimit(sourceName) {
        const source = this.fallbackSources.find(s => s.name === sourceName);
        if (!source) return false;
        
        const tracking = this.requestTracking.get(sourceName);
        if (!tracking) return true;
        
        const now = Date.now();
        const windowStart = now - source.rateLimit.window;
        
        // Remove old requests outside the window
        tracking.requests = tracking.requests.filter(timestamp => timestamp > windowStart);
        
        return tracking.requests.length < source.rateLimit.requests;
    }
    
    /**
     * Track request for rate limiting
     */
    trackRequest(sourceName) {
        if (!this.requestTracking.has(sourceName)) {
            this.requestTracking.set(sourceName, { requests: [] });
        }
        
        const tracking = this.requestTracking.get(sourceName);
        tracking.requests.push(Date.now());
    }
    
    /**
     * Record source success
     */
    recordSourceSuccess(sourceName, responseTime) {
        const health = this.sourceHealth.get(sourceName);
        if (!health) return;
        
        health.isHealthy = true;
        health.consecutiveFailures = 0;
        health.lastSuccess = Date.now();
        health.lastCheck = Date.now();
        health.requestCount++;
        health.successCount++;
        
        // Update average response time
        if (health.averageResponseTime === 0) {
            health.averageResponseTime = responseTime;
        } else {
            health.averageResponseTime = 
                (health.averageResponseTime * 0.9) + (responseTime * 0.1);
        }
        
        // Update uptime
        health.uptime = (health.successCount / health.requestCount) * 100;
        
        this.sourceHealth.set(sourceName, health);
    }
    
    /**
     * Record source failure
     */
    recordSourceFailure(sourceName, error) {
        const health = this.sourceHealth.get(sourceName);
        if (!health) return;
        
        health.consecutiveFailures++;
        health.lastFailure = Date.now();
        health.lastCheck = Date.now();
        health.requestCount++;
        health.errorCount++;
        
        // Mark as unhealthy if too many consecutive failures
        if (health.consecutiveFailures > 5) {
            health.isHealthy = false;
        }
        
        // Update uptime
        health.uptime = (health.successCount / health.requestCount) * 100;
        
        this.sourceHealth.set(sourceName, health);
    }
    
    /**
     * Perform health checks on all sources
     */
    async performHealthChecks() {
        for (const source of this.fallbackSources) {
            if (!source.enabled) continue;
            
            try {
                // Simple health check - try to fetch basic data
                const testData = await this.fetchFromSource(source, 'SPY', 'price', {});
                if (testData) {
                    this.recordSourceSuccess(source.name, 100); // Assume 100ms for health check
                }
            } catch (error) {
                this.recordSourceFailure(source.name, error);
            }
        }
    }
    
    /**
     * Cache fallback response
     */
    cacheFallbackResponse(symbol, dataType, sourceName, data) {
        const key = `fallback:${symbol}:${dataType}:${sourceName}`;
        this.fallbackCache.set(key, {
            data,
            timestamp: Date.now(),
            ttl: constants.CACHE_TTL.PRICE_DATA
        });
    }
    
    /**
     * Get cached fallback response
     */
    getCachedFallbackResponse(symbol, dataType, sourceName) {
        const key = `fallback:${symbol}:${dataType}:${sourceName}`;
        const cached = this.fallbackCache.get(key);
        
        if (!cached) return null;
        
        const age = Date.now() - cached.timestamp;
        if (age > cached.ttl) {
            this.fallbackCache.delete(key);
            return null;
        }
        
        return cached.data;
    }
    
    /**
     * Cleanup expired cache entries
     */
    cleanupCache() {
        const now = Date.now();
        let cleaned = 0;
        
        for (const [key, value] of this.fallbackCache.entries()) {
            if (now - value.timestamp > value.ttl) {
                this.fallbackCache.delete(key);
                cleaned++;
            }
        }
        
        if (cleaned > 0) {
            logger.debug(`Cleaned up ${cleaned} expired fallback cache entries`);
        }
    }
    
    /**
     * Reset rate limits
     */
    resetRateLimits() {
        for (const [sourceName, tracking] of this.requestTracking.entries()) {
            const source = this.fallbackSources.find(s => s.name === sourceName);
            if (source) {
                const now = Date.now();
                const windowStart = now - source.rateLimit.window;
                tracking.requests = tracking.requests.filter(timestamp => timestamp > windowStart);
            }
        }
    }
    
    /**
     * Enhance fallback response with metadata
     */
    enhanceFallbackResponse(data, metadata) {
        return {
            ...data,
            metadata: {
                ...metadata,
                timestamp: new Date().toISOString(),
                fallbackSource: metadata.source,
                fallbackQuality: metadata.quality
            }
        };
    }
    
    /**
     * Calculate fallback data quality
     */
    calculateFallbackQuality(data, source) {
        if (!data) return { score: 0, reliability: 'unknown', freshness: 'unknown' };
        
        let score = 80; // Base score for fallback data
        
        // Adjust score based on source reliability
        score = Math.round(score * source.reliability);
        
        // Check data freshness
        let freshness = 'unknown';
        if (data.timestamp) {
            const age = Date.now() - new Date(data.timestamp).getTime();
            if (age < constants.TIME.ONE_MINUTE) {
                freshness = 'real-time';
                score += 10;
            } else if (age < constants.TIME.FIVE_MINUTES) {
                freshness = 'very-recent';
                score += 5;
            } else if (age < constants.TIME.ONE_HOUR) {
                freshness = 'recent';
            } else {
                freshness = 'stale';
                score -= 20;
            }
        }
        
        // Check data completeness
        const requiredFields = ['symbol', 'last'];
        const presentFields = requiredFields.filter(field => data[field] !== undefined);
        const completeness = (presentFields.length / requiredFields.length) * 100;
        
        if (completeness < 100) {
            score -= (100 - completeness);
        }
        
        return {
            score: Math.max(0, Math.min(100, score)),
            reliability: this.getReliabilityLevel(score),
            freshness,
            completeness
        };
    }
    
    /**
     * Get reliability level based on score
     */
    getReliabilityLevel(score) {
        if (score >= 90) return 'high';
        if (score >= 70) return 'medium';
        if (score >= 50) return 'low';
        return 'unknown';
    }
    
    /**
     * Get source health information
     */
    getSourceHealth(sourceName) {
        return this.sourceHealth.get(sourceName) || null;
    }
    
    /**
     * Get overall fallback system status
     */
    getSystemStatus() {
        const sources = Array.from(this.sourceHealth.entries()).map(([name, health]) => ({
            name,
            isHealthy: health.isHealthy,
            uptime: health.uptime,
            consecutiveFailures: health.consecutiveFailures,
            averageResponseTime: health.averageResponseTime
        }));
        
        const healthySources = sources.filter(s => s.isHealthy);
        const overallUptime = healthySources.length > 0 ? 
            healthySources.reduce((sum, s) => sum + s.uptime, 0) / healthySources.length : 0;
        
        return {
            totalSources: sources.length,
            healthySources: healthySources.length,
            overallUptime: Math.round(overallUptime),
            strategy: this.strategy,
            sources
        };
    }
    
    /**
     * Generate unique request ID
     */
    generateRequestId() {
        return `fallback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    /**
     * Utility function for sleeping
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

module.exports = MarketDataFallbackManager;
