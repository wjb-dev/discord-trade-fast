// src/ai/tools/market/marketDataTools.js
const { DynamicStructuredTool } = require("@langchain/core/tools");
const { z } = require("zod");

/**
 * Enhanced Market Data Tools for Discord Trading Bot
 * Updated to use new Market Data API endpoints with enhanced capabilities
 */

/**
 * Get real-time quote with bid/ask spreads and market data
 */
const getQuote = new DynamicStructuredTool({
    name: "get_quote",
    description: "Get real-time market quote with bid/ask spreads, volume analysis, and market intelligence for a stock symbol. Use this for live price monitoring and current market conditions.",
    schema: z.object({
        symbol: z.string().describe("Stock symbol (e.g., AAPL, TSLA, NVDA)")
    }),
    func: async ({ symbol }) => {
        try {
            // This will be bound to the actual market data service in AIProcessor
            const marketData = global.marketDataService;
            if (!marketData) {
                throw new Error("Market data service not available");
            }

            const data = await marketData.getQuote(symbol);
            
            return JSON.stringify({
                symbol: data.symbol,
                current_price: data.quote?.mid_price || data.quote?.ask_price,
                bid_price: data.quote?.bid_price,
                ask_price: data.quote?.ask_price,
                bid_size: data.quote?.bid_size,
                ask_size: data.quote?.ask_size,
                spread: data.quote?.spread,
                spread_percentage: data.quote?.spread_pct,
                exchange: data.quote?.ask_exchange,
                timestamp: data.timestamp,
                source: data.source,
                data_quality: data.quality
            });
        } catch (error) {
            return JSON.stringify({
                error: `Failed to get quote for ${symbol}: ${error.message}`,
                symbol,
                timestamp: new Date().toISOString()
            });
        }
    }
});

/**
 * Get daily performance and change data
 */
const getDailyChange = new DynamicStructuredTool({
    name: "get_daily_change",
    description: "Get daily percentage change, dollar change, and performance metrics for a stock symbol. Use this for quick performance overview and trend identification.",
    schema: z.object({
        symbol: z.string().describe("Stock symbol (e.g., AAPL, TSLA, NVDA)")
    }),
    func: async ({ symbol }) => {
        try {
            const marketData = global.marketDataService;
            if (!marketData) {
                throw new Error("Market data service not available");
            }

            const data = await marketData.getDailyChange(symbol);
            
            return JSON.stringify({
                symbol: data.symbol,
                daily_change_percent: data.daily_change,
                current_price: data.current_price,
                previous_close: data.previous_close,
                change_dollar: data.change_dollar,
                timestamp: data.timestamp,
                source: data.source,
                data_quality: data.quality
            });
        } catch (error) {
            return JSON.stringify({
                error: `Failed to get daily change for ${symbol}: ${error.message}`,
                symbol,
                timestamp: new Date().toISOString()
            });
        }
    }
});

/**
 * Get comprehensive market intelligence and analysis
 */
const getMarketIntelligence = new DynamicStructuredTool({
    name: "get_market_intelligence",
    description: "Get comprehensive market intelligence including volume analysis, bid-ask imbalance, price momentum, and trading signals. Use this for AI trading insights and market analysis.",
    schema: z.object({
        symbol: z.string().describe("Stock symbol (e.g., AAPL, TSLA, NVDA)"),
        include_volume: z.boolean().optional().describe("Include volume analysis (default: true)"),
        include_imbalance: z.boolean().optional().describe("Include bid-ask imbalance analysis (default: true)"),
        include_momentum: z.boolean().optional().describe("Include price momentum indicators (default: true)")
    }),
    func: async ({ symbol, include_volume = true, include_imbalance = true, include_momentum = true }) => {
        try {
            const marketData = global.marketDataService;
            if (!marketData) {
                throw new Error("Market data service not available");
            }

            const options = { include_volume, include_imbalance, include_momentum };
            const data = await marketData.getMarketIntelligence(symbol, options);
            
            return JSON.stringify({
                symbol: data.symbol,
                volume_analysis: include_volume ? data.volume_analysis : undefined,
                bid_ask_imbalance: include_imbalance ? data.bid_ask_imbalance : undefined,
                momentum_indicators: include_momentum ? data.momentum_indicators : undefined,
                trading_signals: data.trading_signals,
                timestamp: data.timestamp,
                source: data.source,
                data_quality: data.quality
            });
        } catch (error) {
            return JSON.stringify({
                error: `Failed to get market intelligence for ${symbol}: ${error.message}`,
                symbol,
                timestamp: new Date().toISOString()
            });
        }
    }
});

/**
 * Get historical OHLCV data for technical analysis
 */
const getCandles = new DynamicStructuredTool({
    name: "get_candles",
    description: "Get historical OHLCV (Open, High, Low, Close, Volume) data for technical analysis and charting. Use this for trend analysis and pattern recognition.",
    schema: z.object({
        symbol: z.string().describe("Stock symbol (e.g., AAPL, TSLA, NVDA)"),
        timeframe: z.enum(["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w", "1M"]).optional().describe("Timeframe for data (default: 1d)"),
        limit: z.number().min(1).max(1000).optional().describe("Number of candles to fetch (default: 100)"),
        start: z.string().optional().describe("Start date in ISO format (e.g., 2024-01-01)"),
        end: z.string().optional().describe("End date in ISO format (e.g., 2024-12-31)")
    }),
    func: async ({ symbol, timeframe = "1d", limit = 100, start, end }) => {
        try {
            const marketData = global.marketDataService;
            if (!marketData) {
                throw new Error("Market data service not available");
            }

            const options = { timeframe, limit, start, end };
            const data = await marketData.getCandles(symbol, options);
            
            return JSON.stringify({
                symbol: data.symbol,
                timeframe: data.timeframe,
                candles: data.candles?.slice(0, 5), // Show first 5 candles for brevity
                total_candles: data.candles?.length || 0,
                start_date: data.start_date,
                end_date: data.end_date,
                timestamp: data.timestamp,
                source: data.source,
                data_quality: data.quality
            });
        } catch (error) {
            return JSON.stringify({
                error: `Failed to get candles for ${symbol}: ${error.message}`,
                symbol,
                timestamp: new Date().toISOString()
            });
        }
    }
});

/**
 * Get technical indicators for analysis
 */
const getTechnicalIndicators = new DynamicStructuredTool({
    name: "get_technical_indicators",
    description: "Get technical indicators (SMA, RSI, MACD, Bollinger Bands, etc.) for a stock symbol. Use this for technical analysis and trading signal generation.",
    schema: z.object({
        symbol: z.string().describe("Stock symbol (e.g., AAPL, TSLA, NVDA)"),
        indicators: z.array(z.string()).optional().describe("Specific indicators to fetch (default: all available)"),
        periods: z.array(z.number()).optional().describe("Periods for indicators (e.g., [14, 20, 50] for SMA)"),
        days: z.number().min(1).max(365).optional().describe("Number of days to analyze (default: 30)")
    }),
    func: async ({ symbol, indicators, periods, days = 30 }) => {
        try {
            const marketData = global.marketDataService;
            if (!marketData) {
                throw new Error("Market data service not available");
            }

            const options = { indicators, periods, days };
            const data = await marketData.getTechnicalIndicators(symbol, options);
            
            return JSON.stringify({
                symbol: data.symbol,
                current_price: data.current_price,
                indicators: data.indicators,
                signals: data.signals,
                support_resistance: data.support_resistance,
                timestamp: data.timestamp,
                source: data.source,
                data_quality: data.quality
            });
        } catch (error) {
            return JSON.stringify({
                error: `Failed to get technical indicators for ${symbol}: ${error.message}`,
                symbol,
                timestamp: new Date().toISOString()
            });
        }
    }
});

/**
 * Get candlestick patterns and signals
 */
const getCandlestickPatterns = new DynamicStructuredTool({
    name: "get_candlestick_patterns",
    description: "Get candlestick patterns (hammer, doji, engulfing, etc.) and their trading signals. Use this for pattern recognition and entry/exit timing.",
    schema: z.object({
        symbol: z.string().describe("Stock symbol (e.g., AAPL, TSLA, NVDA)"),
        patterns: z.array(z.string()).optional().describe("Specific patterns to look for (default: all available)"),
        days: z.number().min(1).max(365).optional().describe("Number of days to analyze (default: 30)")
    }),
    func: async ({ symbol, patterns, days = 30 }) => {
        try {
            const marketData = global.marketDataService;
            if (!marketData) {
                throw new Error("Market data service not available");
            }

            const options = { patterns, days };
            const data = await marketData.getCandlestickPatterns(symbol, options);
            
            return JSON.stringify({
                symbol: data.symbol,
                patterns: data.patterns,
                summary: data.summary,
                strongest_signal: data.strongest_signal,
                timestamp: data.timestamp,
                source: data.source,
                data_quality: data.quality
            });
        } catch (error) {
            return JSON.stringify({
                error: `Failed to get candlestick patterns for ${symbol}: ${error.message}`,
                symbol,
                timestamp: new Date().toISOString()
            });
        }
    }
});

/**
 * Get financial news articles
 */
const getNewsArticles = new DynamicStructuredTool({
    name: "get_news_articles",
    description: "Get financial news articles related to specific symbols or general market news. Use this for fundamental analysis and market sentiment.",
    schema: z.object({
        symbols: z.array(z.string()).optional().describe("Specific symbols to filter news (e.g., ['AAPL', 'TSLA'])"),
        limit: z.number().min(1).max(50).optional().describe("Number of articles to fetch (default: 10)"),
        include_content: z.boolean().optional().describe("Include full article content (default: false)"),
        exclude_contentless: z.boolean().optional().describe("Exclude articles without content (default: true)"),
        sort: z.enum(["relevance", "date", "popularity"]).optional().describe("Sort order (default: relevance)"),
        start: z.string().optional().describe("Start date in ISO format"),
        end: z.string().optional().describe("End date in ISO format")
    }),
    func: async ({ symbols, limit = 10, include_content = false, exclude_contentless = true, sort = "relevance", start, end }) => {
        try {
            const marketData = global.marketDataService;
            if (!marketData) {
                throw new Error("Market data service not available");
            }

            const options = { symbols, limit, include_content, exclude_contentless, sort, start, end };
            const data = await marketData.getNewsArticles(options);
            
            return JSON.stringify({
                articles: data.items?.slice(0, 3), // Show first 3 articles for brevity
                total_count: data.total_count,
                symbols: data.symbols,
                timestamp: data.timestamp,
                source: data.source,
                data_quality: data.quality
            });
        } catch (error) {
            return JSON.stringify({
                error: `Failed to get news articles: ${error.message}`,
                symbols,
                timestamp: new Date().toISOString()
            });
        }
    }
});

/**
 * Get comprehensive analysis in one request
 */
const getComprehensiveAnalysis = new DynamicStructuredTool({
    name: "get_comprehensive_analysis",
    description: "Get comprehensive market analysis including quote, technical indicators, patterns, and news in one request. Use this for complete market overview and analysis.",
    schema: z.object({
        symbol: z.string().describe("Stock symbol (e.g., AAPL, TSLA, NVDA)"),
        include_technical: z.boolean().optional().describe("Include technical analysis (default: true)"),
        include_patterns: z.boolean().optional().describe("Include candlestick patterns (default: true)"),
        include_news: z.boolean().optional().describe("Include recent news (default: true)"),
        include_volume: z.boolean().optional().describe("Include volume analysis (default: true)")
    }),
    func: async ({ symbol, include_technical = true, include_patterns = true, include_news = true, include_volume = true }) => {
        try {
            const marketData = global.marketDataService;
            if (!marketData) {
                throw new Error("Market data service not available");
            }

            const options = { include_technical, include_patterns, include_news, include_volume };
            const data = await marketData.getComprehensiveAnalysis(symbol, options);
            
            return JSON.stringify({
                symbol: data.symbol,
                quote: data.quote,
                technical: include_technical ? data.technical : undefined,
                patterns: include_patterns ? data.patterns : undefined,
                news: include_news ? data.news : undefined,
                volume: include_volume ? data.volume : undefined,
                summary: data.summary,
                timestamp: data.timestamp,
                source: data.source,
                data_quality: data.quality
            });
        } catch (error) {
            return JSON.stringify({
                error: `Failed to get comprehensive analysis for ${symbol}: ${error.message}`,
                symbol,
                timestamp: new Date().toISOString()
            });
        }
    }
});

// Export array of all tools
const marketDataTools = [
    getQuote,
    getDailyChange,
    getMarketIntelligence,
    getCandles,
    getTechnicalIndicators,
    getCandlestickPatterns,
    getNewsArticles,
    getComprehensiveAnalysis
];

// Legacy exports for backward compatibility
const getPrice = getQuote;
const getChange = getDailyChange;
const getBars = getCandles;
const getLevels = getTechnicalIndicators;
const getComprehensiveData = getComprehensiveAnalysis;

module.exports = {
    marketDataTools,
    getQuote,
    getDailyChange,
    getMarketIntelligence,
    getCandles,
    getTechnicalIndicators,
    getCandlestickPatterns,
    getNewsArticles,
    getComprehensiveAnalysis,
    // Legacy exports
    getPrice,
    getChange,
    getBars,
    getLevels,
    getComprehensiveData
};
