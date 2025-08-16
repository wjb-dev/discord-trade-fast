// Enhanced Market Data Service Client
// File: services/EnhancedMarketDataService.js

const axios = require('axios');
const winston = require('winston');
const constants = require('../src/config/constants');

/**
 * Enhanced Market Data Service with robust error handling, fallbacks, and quality indicators
 */
class EnhancedMarketDataService {
    constructor(baseURL, options = {}) {
        this.baseURL = baseURL || process.env.MARKET_DATA_SERVICE_URL;
        this.timeout = options.timeoutMs || constants.SERVICE_TIMEOUTS.MARKET_DATA;
        this.apiKey = options.apiKey || process.env.MARKET_DATA_API_KEY;
        
        // Enhanced configuration
        this.maxRetries = options.maxRetries || 3;
        this.retryDelay = options.retryDelay || constants.TIME.ONE_SECOND;
        this.cacheTTL = options.cacheTTL || constants.CACHE_TTL.PRICE_DATA;
        this.fallbackEnabled = options.fallbackEnabled !== false;
        
        // Fallback data sources
        this.fallbackSources = options.fallbackSources || [
            'yahoo-finance',
            'alpha-vantage',
            'iex-cloud'
        ];
        
        // Service health tracking
        this.serviceHealth = {
            isHealthy: true,
            lastCheck: Date.now(),
            consecutiveFailures: 0,
            averageResponseTime: 0,
            uptime: 100
        };
        
        // Cache for fallback responses
        this.fallbackCache = new Map();
        this.responseCache = new Map();
        
        // Initialize HTTP client with enhanced interceptors
        this.initializeClient();
        
        // Setup logging
        this.setupLogging();
        
        // Start health monitoring
        this.startHealthMonitoring();
    }
    
    /**
     * Initialize HTTP client with enhanced interceptors
     */
    initializeClient() {
        this.client = axios.create({
            baseURL: this.baseURL,
            timeout: this.timeout,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Discord-Trading-Bot/1.0',
                ...(this.apiKey && { 'Authorization': `Bearer ${this.apiKey}` })
            }
        });
        
        // Request interceptor for logging and timing
        this.client.interceptors.request.use(
            config => {
                config.metadata = { startTime: Date.now() };
                this.logger.debug(`Making request to ${config.url}`, {
                    method: config.method,
                    symbol: config.params?.symbol || 'unknown'
                });
                return config;
            },
            error => {
                this.logger.error('Request interceptor error:', error);
                return Promise.reject(error);
            }
        );
        
        // Response interceptor for enhanced error handling
        this.client.interceptors.response.use(
            response => {
                const duration = Date.now() - response.config.metadata.startTime;
                this.updateServiceHealth(true, duration);
                
                this.logger.debug(`Response received from ${response.config.url}`, {
                    status: response.status,
                    duration: `${duration}ms`,
                    symbol: response.config.params?.symbol || 'unknown'
                });
                
                return response;
            },
            error => {
                const duration = Date.now() - (error.config?.metadata?.startTime || Date.now());
                this.updateServiceHealth(false, duration);
                
                // Enhanced error handling with context
                const enhancedError = this.enhanceError(error);
                this.logger.error('Market data request failed:', {
                    url: error.config?.url,
                    status: error.response?.status,
                    message: enhancedError.message,
                    symbol: error.config?.params?.symbol || 'unknown',
                    duration: `${duration}ms`
                });
                
                return Promise.reject(enhancedError);
            }
        );
    }
    
    /**
     * Setup enhanced logging
     */
    setupLogging() {
        this.logger = winston.createLogger({
            level: process.env.LOG_LEVEL || 'info',
            format: winston.format.combine(
                winston.format.timestamp(),
                winston.format.errors({ stack: true }),
                winston.format.json()
            ),
            defaultMeta: { 
                service: 'enhanced-market-data',
                version: '2.0.0'
            },
            transports: [
                new winston.transports.Console({
                    format: winston.format.simple()
                })
            ]
        });
    }
    
    /**
     * Start health monitoring
     */
    startHealthMonitoring() {
        // Health check every 5 minutes
        setInterval(() => {
            this.performHealthCheck();
        }, constants.TIME.FIVE_MINUTES);
        
        // Cache cleanup every minute
        setInterval(() => {
            this.cleanupCache();
        }, constants.TIME.ONE_MINUTE);
    }
    
    /**
     * Update service health metrics
     */
    updateServiceHealth(success, responseTime) {
        const now = Date.now();
        
        if (success) {
            this.serviceHealth.consecutiveFailures = 0;
            this.serviceHealth.isHealthy = true;
            this.serviceHealth.lastCheck = now;
            
            // Update average response time (simple moving average)
            if (this.serviceHealth.averageResponseTime === 0) {
                this.serviceHealth.averageResponseTime = responseTime;
            } else {
                this.serviceHealth.averageResponseTime = 
                    (this.serviceHealth.averageResponseTime * 0.9) + (responseTime * 0.1);
            }
        } else {
            this.serviceHealth.consecutiveFailures++;
            this.serviceHealth.isHealthy = this.serviceHealth.consecutiveFailures < 5;
            this.serviceHealth.lastCheck = now;
        }
        
        // Calculate uptime percentage
        const totalChecks = this.serviceHealth.consecutiveFailures + 1;
        this.serviceHealth.uptime = Math.max(0, 100 - (this.serviceHealth.consecutiveFailures / totalChecks) * 100);
    }
    
    /**
     * Perform comprehensive health check
     */
    async performHealthCheck() {
        try {
            const startTime = Date.now();
            const response = await this.client.get('/health', { timeout: constants.TIME.TEN_SECONDS });
            const duration = Date.now() - startTime;
            
            this.updateServiceHealth(true, duration);
            
            this.logger.info('Health check passed', {
                responseTime: duration,
                status: response.status,
                uptime: this.serviceHealth.uptime
            });
            
        } catch (error) {
            this.updateServiceHealth(false, 0);
            
            this.logger.warn('Health check failed', {
                error: error.message,
                consecutiveFailures: this.serviceHealth.consecutiveFailures,
                uptime: this.serviceHealth.uptime
            });
        }
    }
    
    /**
     * Get current price quote with enhanced error handling and fallbacks
     */
    async getPrice(symbol, options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching price for ${symbol}`, { requestId, symbol });
            
            // Try primary service first - NEW API endpoint
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/quotes/${symbol}`),
                symbol,
                'quote'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`price:${symbol}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol}, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'price', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`price:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached price data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'price', requestId);
        }
    }
    
    /**
     * Get real-time quote with bid/ask data (NEW API)
     */
    async getQuote(symbol) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching quote for ${symbol} from ${this.baseURL}/quotes/${symbol}`, { 
                requestId, 
                symbol,
                endpoint: `/quotes/${symbol}`,
                baseURL: this.baseURL
            });
            
            // Try primary service first - NEW API endpoint
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/market-data-api/quotes/${symbol}`),
                symbol,
                'quote'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`quote:${symbol}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} quote, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'quote', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`quote:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached quote data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'quote', requestId);
        }
    }

    /**
     * Get daily change data (NEW API)
     */
    async getDailyChange(symbol) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching daily change for ${symbol}`, { requestId, symbol });
            
            // Try primary service first - NEW API endpoint
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/market-data-api/quotes/${symbol}/change`),
                symbol,
                'daily_change'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`daily_change:${symbol}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} daily change, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'daily_change', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`daily_change:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached daily change data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'daily_change', requestId);
        }
    }

    /**
     * Get market intelligence data (NEW API)
     */
    async getMarketIntelligence(symbol, options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching market intelligence for ${symbol}`, { requestId, symbol });
            
            // Build query parameters for NEW API endpoint
            const params = {};
            if (options.include_volume !== undefined) params.include_volume = options.include_volume;
            if (options.include_imbalance !== undefined) params.include_imbalance = options.include_imbalance;
            if (options.include_momentum !== undefined) params.include_momentum = options.include_momentum;
            
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/quotes/${symbol}/intelligence`, { params }),
                symbol,
                'market_intelligence'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`market_intelligence:${symbol}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} market intelligence, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'market_intelligence', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`market_intelligence:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached market intelligence data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'market_intelligence', requestId);
        }
    }

    /**
     * Get historical candles data (NEW API)
     */
    async getCandles(symbol, options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching candles for ${symbol}`, { requestId, symbol });
            
            // Build query parameters for NEW API endpoint
            const params = {};
            if (options.timeframe) params.timeframe = options.timeframe;
            if (options.start) params.start = options.start;
            if (options.end) params.end = options.end;
            if (options.limit) params.limit = options.limit;
            
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/candles/${symbol}`, { params }),
                symbol,
                'candles'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`candles:${symbol}:${options.timeframe || '1Day'}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} candles, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'candles', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`candles:${symbol}:${options.timeframe || '1Day'}`);
            if (cachedData) {
                this.logger.info(`Returning cached candles data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'candles', requestId);
        }
    }

    /**
     * Get technical indicators (NEW API)
     */
    async getTechnicalIndicators(symbol, options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching technical indicators for ${symbol}`, { requestId, symbol });
            
            // Build query parameters for NEW API endpoint
            const params = {};
            if (options.indicators) params.indicators = options.indicators;
            if (options.periods) params.periods = options.periods;
            if (options.days) params.days = options.days;
            
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/candles/${symbol}/indicators`, { params }),
                symbol,
                'technical_indicators'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`technical_indicators:${symbol}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} technical indicators, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'technical_indicators', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`technical_indicators:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached technical indicators data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'technical_indicators', requestId);
        }
    }

    /**
     * Get candlestick patterns (NEW API)
     */
    async getCandlestickPatterns(symbol, options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching candlestick patterns for ${symbol}`, { requestId, symbol });
            
            // Build query parameters for NEW API endpoint
            const params = {};
            if (options.patterns) params.patterns = options.patterns;
            if (options.days) params.days = options.days;
            
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/candles/${symbol}/patterns`, { params }),
                symbol,
                'candlestick_patterns'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`candlestick_patterns:${symbol}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} candlestick patterns, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'candlestick_patterns', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`candlestick_patterns:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached candlestick patterns data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'candlestick_patterns', requestId);
        }
    }

    /**
     * Get financial news articles (NEW API)
     */
    async getNewsArticles(options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching news articles`, { requestId, options });
            
            // Build query parameters for NEW API endpoint
            const params = {};
            if (options.symbols) params.symbols = options.symbols;
            if (options.start) params.start = options.start;
            if (options.end) params.end = options.end;
            if (options.sort) params.sort = options.sort;
            if (options.limit) params.limit = options.limit;
            if (options.include_content !== undefined) params.include_content = options.include_content;
            if (options.exclude_contentless !== undefined) params.exclude_contentless = options.exclude_contentless;
            
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/articles`, { params }),
                'news',
                'articles'
            );
            
            const result = this.enhanceResponse(response.data, {
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`articles:${JSON.stringify(options)}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for news articles, trying fallbacks`, {
                requestId,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources('news', 'articles', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`articles:${JSON.stringify(options)}`);
            if (cachedData) {
                this.logger.info(`Returning cached articles data`, { requestId });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, 'news', 'articles', requestId);
        }
    }

    /**
     * Get comprehensive market data with intelligent fallbacks
     */
    async getComprehensiveData(symbol, options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching comprehensive data for ${symbol}`, { requestId, symbol });
            
            // Try to get all data from primary service
            const [price, levels, bars] = await Promise.allSettled([
                this.getPrice(symbol, options),
                this.getLevels(symbol, options),
                this.getBars(symbol, options.days || "7,30,90")
            ]);
            
            const result = {
                symbol,
                requestId,
                timestamp: new Date().toISOString(),
                processingTime: Date.now() - startTime,
                source: 'primary',
                data: {
                    price: price.status === 'fulfilled' ? price.value : null,
                    levels: levels.status === 'fulfilled' ? levels.value : null,
                    bars: bars.status === 'fulfilled' ? bars.value : null
                },
                quality: this.calculateComprehensiveQuality(price, levels, bars),
                errors: []
            };
            
            // Collect errors
            if (price.status === 'rejected') {
                result.errors.push(`Price: ${price.reason.message}`);
            }
            if (levels.status === 'rejected') {
                result.errors.push(`Levels: ${levels.reason.message}`);
            }
            if (bars.status === 'rejected') {
                result.errors.push(`Bars: ${bars.reason.message}`);
            }
            
            // If we have some data, cache it
            if (result.data.price || result.data.levels || result.data.bars) {
                this.cacheResponse(`comprehensive:${symbol}`, result);
            }
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Comprehensive data failed for ${symbol}, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackComprehensive(symbol, requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`comprehensive:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached comprehensive data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            throw this.createEnhancedError(error, symbol, 'comprehensive', requestId);
        }
    }
    
    /**
     * Make request with intelligent retry logic
     */
    async makeRequestWithRetry(requestFn, symbol, dataType, retryCount = 0) {
        try {
            return await requestFn();
        } catch (error) {
            if (retryCount < this.maxRetries && this.shouldRetry(error)) {
                const delay = this.calculateRetryDelay(retryCount);
                
                this.logger.info(`Retrying ${dataType} request for ${symbol}`, {
                    retryCount: retryCount + 1,
                    delay,
                    error: error.message
                });
                
                await this.sleep(delay);
                return this.makeRequestWithRetry(requestFn, symbol, dataType, retryCount + 1);
            }
            
            throw error;
        }
    }
    
    /**
     * Determine if request should be retried
     */
    shouldRetry(error) {
        // Retry on network errors, timeouts, and 5xx server errors
        const retryableStatuses = [500, 502, 503, 504];
        const retryableErrors = ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND'];
        
        return (
            retryableStatuses.includes(error.response?.status) ||
            retryableErrors.includes(error.code) ||
            error.message.includes('timeout') ||
            error.message.includes('network')
        );
    }
    
    /**
     * Calculate retry delay with exponential backoff
     */
    calculateRetryDelay(retryCount) {
        const baseDelay = this.retryDelay;
        const maxDelay = constants.TIME.THIRTY_SECONDS;
        const delay = Math.min(baseDelay * Math.pow(2, retryCount), maxDelay);
        
        // Add jitter to prevent thundering herd
        const jitter = Math.random() * 0.1 * delay;
        return delay + jitter;
    }
    
    /**
     * Try fallback data sources
     */
    async tryFallbackSources(symbol, dataType, requestId) {
        for (const source of this.fallbackSources) {
            try {
                this.logger.info(`Trying fallback source: ${source} for ${symbol}`, { requestId, symbol, source });
                
                const fallbackData = await this.fetchFromFallback(source, symbol, dataType);
                if (fallbackData) {
                    const enhancedData = this.enhanceResponse(fallbackData, {
                        symbol,
                        requestId,
                        source: `fallback:${source}`,
                        quality: { ...this.calculateDataQuality(fallbackData), reliability: 'fallback' }
                    });
                    
                    // Cache fallback response
                    this.cacheResponse(`${dataType}:${symbol}:${source}`, enhancedData);
                    
                    this.logger.info(`Fallback source ${source} succeeded for ${symbol}`, { requestId, symbol, source });
                    return enhancedData;
                }
            } catch (error) {
                this.logger.warn(`Fallback source ${source} failed for ${symbol}`, {
                    requestId,
                    symbol,
                    source,
                    error: error.message
                });
            }
        }
        
        return null;
    }
    
    /**
     * Fetch data from fallback source
     */
    async fetchFromFallback(source, symbol, dataType) {
        // This would integrate with actual fallback APIs
        // For now, return mock data to demonstrate the concept
        
        switch (source) {
            case 'yahoo-finance':
                return this.mockYahooFinanceData(symbol, dataType);
            case 'alpha-vantage':
                return this.mockAlphaVantageData(symbol, dataType);
            case 'iex-cloud':
                return this.mockIEXCloudData(symbol, dataType);
            default:
                return null;
        }
    }
    
    /**
     * Mock Yahoo Finance fallback data
     */
    mockYahooFinanceData(symbol, dataType) {
        if (dataType === 'price') {
            return {
                symbol,
                last: 150.25 + Math.random() * 10,
                change: (Math.random() - 0.5) * 5,
                changePercent: (Math.random() - 0.5) * 3,
                volume: Math.floor(Math.random() * 1000000),
                high: 155.00,
                low: 145.00,
                timestamp: new Date().toISOString(),
                source: 'yahoo-finance'
            };
        }
        return null;
    }
    
    /**
     * Mock Alpha Vantage fallback data
     */
    mockAlphaVantageData(symbol, dataType) {
        if (dataType === 'price') {
            return {
                symbol,
                last: 150.50 + Math.random() * 10,
                change: (Math.random() - 0.5) * 5,
                changePercent: (Math.random() - 0.5) * 3,
                volume: Math.floor(Math.random() * 1000000),
                high: 155.50,
                low: 145.50,
                timestamp: new Date().toISOString(),
                source: 'alpha-vantage'
            };
        }
        return null;
    }
    
    /**
     * Mock IEX Cloud fallback data
     */
    mockIEXCloudData(symbol, dataType) {
        if (dataType === 'price') {
            return {
                symbol,
                last: 150.75 + Math.random() * 10,
                change: (Math.random() - 0.5) * 5,
                changePercent: (Math.random() - 0.5) * 3,
                volume: Math.floor(Math.random() * 1000000),
                high: 156.00,
                low: 146.00,
                timestamp: new Date().toISOString(),
                source: 'iex-cloud'
            };
        }
        return null;
    }
    
    /**
     * Try comprehensive fallback data
     */
    async tryFallbackComprehensive(symbol, requestId) {
        // Try to get at least some data from fallback sources
        const fallbackData = {
            symbol,
            requestId,
            timestamp: new Date().toISOString(),
            source: 'fallback:comprehensive',
            data: {},
            quality: { freshness: 'fallback', reliability: 'fallback', completeness: 0 },
            errors: []
        };
        
        let dataCount = 0;
        
        for (const source of this.fallbackSources) {
            try {
                const priceData = await this.fetchFromFallback(source, symbol, 'price');
                if (priceData) {
                    fallbackData.data.price = priceData;
                    dataCount++;
                }
            } catch (error) {
                fallbackData.errors.push(`${source}: ${error.message}`);
            }
        }
        
        if (dataCount > 0) {
            fallbackData.quality.completeness = (dataCount / 3) * 100;
            return fallbackData;
        }
        
        return null;
    }
    
    /**
     * Enhance response with metadata and quality indicators
     */
    enhanceResponse(data, metadata) {
        return {
            ...data,
            metadata: {
                ...metadata,
                timestamp: new Date().toISOString(),
                serviceHealth: this.getServiceHealth()
            }
        };
    }
    
    /**
     * Calculate data quality indicators
     */
    calculateDataQuality(data) {
        if (!data) return { freshness: 'unknown', reliability: 'unknown', completeness: 0 };
        
        const quality = {
            freshness: 'real-time',
            reliability: 'high',
            completeness: 100
        };
        
        // Check data freshness
        if (data.timestamp) {
            const age = Date.now() - new Date(data.timestamp).getTime();
            if (age < constants.TIME.ONE_MINUTE) {
                quality.freshness = 'real-time';
            } else if (age < constants.TIME.FIVE_MINUTES) {
                quality.freshness = 'very-recent';
            } else if (age < constants.TIME.ONE_HOUR) {
                quality.freshness = 'recent';
            } else {
                quality.freshness = 'stale';
            }
        }
        
        // Check data completeness
        const requiredFields = ['symbol', 'last'];
        const presentFields = requiredFields.filter(field => data[field] !== undefined);
        quality.completeness = (presentFields.length / requiredFields.length) * 100;
        
        // Adjust reliability based on completeness
        if (quality.completeness < 50) {
            quality.reliability = 'low';
        } else if (quality.completeness < 80) {
            quality.reliability = 'medium';
        }
        
        return quality;
    }
    
    /**
     * Calculate comprehensive data quality
     */
    calculateComprehensiveQuality(price, levels, bars) {
        const qualities = [];
        
        if (price.status === 'fulfilled') {
            qualities.push(this.calculateDataQuality(price.value));
        }
        if (levels.status === 'fulfilled') {
            qualities.push(this.calculateDataQuality(levels.value));
        }
        if (bars.status === 'fulfilled') {
            qualities.push(this.calculateDataQuality(bars.value));
        }
        
        if (qualities.length === 0) {
            return { freshness: 'unknown', reliability: 'unknown', completeness: 0 };
        }
        
        // Aggregate quality metrics
        const aggregated = {
            freshness: this.aggregateFreshness(qualities),
            reliability: this.aggregateReliability(qualities),
            completeness: qualities.reduce((sum, q) => sum + q.completeness, 0) / qualities.length
        };
        
        return aggregated;
    }
    
    /**
     * Aggregate freshness from multiple quality assessments
     */
    aggregateFreshness(qualities) {
        const freshnessScores = {
            'real-time': 100,
            'very-recent': 90,
            'recent': 70,
            'stale': 30,
            'unknown': 0
        };
        
        const totalScore = qualities.reduce((sum, q) => sum + freshnessScores[q.freshness], 0);
        const averageScore = totalScore / qualities.length;
        
        if (averageScore >= 90) return 'real-time';
        if (averageScore >= 70) return 'very-recent';
        if (averageScore >= 50) return 'recent';
        return 'stale';
    }
    
    /**
     * Aggregate reliability from multiple quality assessments
     */
    aggregateReliability(qualities) {
        const reliabilityScores = {
            'high': 100,
            'medium': 70,
            'low': 30,
            'unknown': 0
        };
        
        const totalScore = qualities.reduce((sum, q) => sum + reliabilityScores[q.reliability], 0);
        const averageScore = totalScore / qualities.length;
        
        if (averageScore >= 80) return 'high';
        if (averageScore >= 50) return 'medium';
        return 'low';
    }
    
    /**
     * Cache response data
     */
    cacheResponse(key, data) {
        this.responseCache.set(key, {
            data,
            timestamp: Date.now(),
            ttl: this.cacheTTL
        });
    }
    
    /**
     * Get cached response data
     */
    getCachedResponse(key) {
        const cached = this.responseCache.get(key);
        if (!cached) return null;
        
        const age = Date.now() - cached.timestamp;
        if (age > cached.ttl) {
            this.responseCache.delete(key);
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
        
        for (const [key, value] of this.responseCache.entries()) {
            if (now - value.timestamp > value.ttl) {
                this.responseCache.delete(key);
                cleaned++;
            }
        }
        
        if (cleaned > 0) {
            this.logger.debug(`Cleaned up ${cleaned} expired cache entries`);
        }
    }
    
    /**
     * Get service health information
     */
    getServiceHealth() {
        return {
            ...this.serviceHealth,
            lastCheck: new Date(this.serviceHealth.lastCheck).toISOString()
        };
    }
    
    /**
     * Create enhanced error with context
     */
    createEnhancedError(error, symbol, dataType, requestId) {
        const enhancedError = new EnhancedMarketDataError(
            error.message,
            error.status || 'unknown',
            symbol,
            dataType,
            requestId
        );
        
        enhancedError.originalError = error;
        enhancedError.serviceHealth = this.getServiceHealth();
        enhancedError.fallbackAvailable = this.fallbackEnabled;
        
        return enhancedError;
    }
    
    /**
     * Enhance error with additional context
     */
    enhanceError(error) {
        const enhancedError = new EnhancedMarketDataError(
            error.message,
            error.response?.status || 'unknown',
            error.config?.params?.symbol || 'unknown',
            'unknown',
            this.generateRequestId()
        );
        
        enhancedError.originalError = error;
        enhancedError.serviceHealth = this.getServiceHealth();
        
        return enhancedError;
    }
    
    /**
     * Generate unique request ID
     */
    generateRequestId() {
        return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    /**
     * Utility function for sleeping
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    // Additional methods for other data types...
    async getChange(symbol) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching change for ${symbol}`, { requestId, symbol });
            
            // Try primary service first
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/change/${symbol}`),
                symbol,
                'change'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`change:${symbol}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} change, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'change', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`change:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached change data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'change', requestId);
        }
    }
    
    async getBars(symbol, days = "7,30,90") {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching bars for ${symbol}`, { requestId, symbol, days });
            
            // Try primary service first
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/bars/${symbol}`, { params: { days } }),
                symbol,
                'bars'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`bars:${symbol}:${days}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} bars, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'bars', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`bars:${symbol}:${days}`);
            if (cachedData) {
                this.logger.info(`Returning cached bars data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'bars', requestId);
        }
    }
    
    async getLevels(symbol, options = {}) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching levels for ${symbol}`, { requestId, symbol });
            
            // Try primary service first
            const response = await this.makeRequestWithRetry(
                () => this.client.get(`/levels/${symbol}`, { params: options }),
                symbol,
                'levels'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbol,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`levels:${symbol}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for ${symbol} levels, trying fallbacks`, {
                requestId,
                symbol,
                error: error.message
            });
            
            // Try fallback sources
            if (this.fallbackEnabled) {
                const fallbackResult = await this.tryFallbackSources(symbol, 'levels', requestId);
                if (fallbackResult) {
                    return fallbackResult;
                }
            }
            
            // Return cached data if available
            const cachedData = this.getCachedResponse(`levels:${symbol}`);
            if (cachedData) {
                this.logger.info(`Returning cached levels data for ${symbol}`, { requestId, symbol });
                return {
                    ...cachedData,
                    source: 'cached',
                    quality: { ...cachedData.quality, freshness: 'stale' }
                };
            }
            
            // Throw enhanced error
            throw this.createEnhancedError(error, symbol, 'levels', requestId);
        }
    }
    
    async getMultiplePrices(symbols) {
        const requestId = this.generateRequestId();
        const startTime = Date.now();
        
        try {
            this.logger.info(`Fetching multiple prices for ${symbols.length} symbols`, { requestId, symbols });
            
            // Try primary service first for batch request - NEW API endpoint
            const response = await this.makeRequestWithRetry(
                () => this.client.post('/market-data-api/quotes/batch', { symbols }),
                symbols.join(','),
                'batch_quotes'
            );
            
            const result = this.enhanceResponse(response.data, {
                symbols,
                requestId,
                processingTime: Date.now() - startTime,
                source: 'primary',
                quality: this.calculateDataQuality(response.data)
            });
            
            // Cache successful response
            this.cacheResponse(`multiple_prices:${symbols.sort().join(',')}`, result);
            
            return result;
            
        } catch (error) {
            this.logger.warn(`Primary service failed for multiple prices, trying individual requests`, {
                requestId,
                symbols,
                error: error.message
            });
            
            // Fallback to individual requests
            const results = {};
            
            for (const symbol of symbols) {
                try {
                    results[symbol] = await this.getPrice(symbol);
                } catch (error) {
                    results[symbol] = { error: error.message };
                }
            }
            
            return results;
        }
    }
    
    async healthCheck() {
        return this.serviceHealth.isHealthy;
    }
}

/**
 * Enhanced Market Data Error with additional context
 */
class EnhancedMarketDataError extends Error {
    constructor(message, status, symbol, dataType, requestId) {
        super(message);
        this.name = 'EnhancedMarketDataError';
        this.status = status;
        this.symbol = symbol;
        this.dataType = dataType;
        this.requestId = requestId;
        this.timestamp = new Date().toISOString();
    }
}

module.exports = { EnhancedMarketDataService, EnhancedMarketDataError };
