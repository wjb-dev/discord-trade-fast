// Market Data Service Client
// File: services/MarketDataService.js

const axios = require('axios');
const winston = require('winston');
const constants = require('../src/config/constants');

class MarketDataService {
    constructor(baseURL, options = {}) {
        this.baseURL = baseURL || process.env.MARKET_DATA_SERVICE_URL;
        this.timeout = options.timeoutMs || constants.SERVICE_TIMEOUTS.MARKET_DATA;
        this.apiKey = options.apiKey || process.env.MARKET_DATA_API_KEY;

        this.client = axios.create({
            baseURL: this.baseURL,
            timeout: this.timeout,
            headers: {
                'Content-Type': 'application/json',
                ...(this.apiKey && { 'Authorization': `Bearer ${this.apiKey}` })
            }
        });

        // Add response interceptor for error handling
        this.client.interceptors.response.use(
            response => response,
            error => {
                const errorData = {
                    status: error.response?.status,
                    message: error.response?.data?.message || error.message,
                    symbol: error.config?.params?.symbol || 'unknown'
                };
                throw new MarketDataError(errorData.message, errorData.status, errorData.symbol);
            }
        );

        this.logger = winston.createLogger({
            level: 'info',
            format: winston.format.json(),
            defaultMeta: { service: 'market-data-client' }
        });
    }

    /**
     * Get current price quote for a symbol
     * @param {string} symbol - Ticker symbol (e.g., AAPL, BTC-USD)
     * @returns {Promise<PriceQuote>}
     */
    async getPrice(symbol) {
        try {
            this.logger.debug(`Fetching price for ${symbol}`);
            const response = await this.client.get(`/prices/${symbol}`);
            return response.data;
        } catch (error) {
            this.logger.error(`Failed to fetch price for ${symbol}:`, error.message);
            throw error;
        }
    }

    /**
     * Get daily percent change for a symbol
     * @param {string} symbol - Ticker symbol
     * @returns {Promise<number>} - Percent change (e.g., 1.92 for +1.92%)
     */
    async getChange(symbol) {
        try {
            this.logger.debug(`Fetching change for ${symbol}`);
            const response = await this.client.get(`/prices/${symbol}/change`);
            return response.data;
        } catch (error) {
            this.logger.error(`Failed to fetch change for ${symbol}:`, error.message);
            throw error;
        }
    }

    /**
     * Get recent daily bars for a symbol
     * @param {string} symbol - Ticker symbol
     * @param {string} days - Comma-separated lookbacks (e.g., "7,30,90")
     * @returns {Promise<Object>} - Map of days to candle arrays
     */
    async getBars(symbol, days = "7,30,90") {
        try {
            this.logger.debug(`Fetching bars for ${symbol}, days: ${days}`);
            const response = await this.client.get(`/prices/${symbol}/bars`, {
                params: { days }
            });
            return response.data;
        } catch (error) {
            this.logger.error(`Failed to fetch bars for ${symbol}:`, error.message);
            throw error;
        }
    }

    /**
     * Get support/resistance levels for a symbol
     * @param {string} symbol - Ticker symbol
     * @param {Object} options - Query parameters
     * @returns {Promise<SRResponse>}
     */
    async getLevels(symbol, options = {}) {
        try {
            const {
                days = "7,30,90",
                maxLevels = 10,
                swingWindow = 2,
                toleranceFactor = 0.5
            } = options;

            this.logger.debug(`Fetching levels for ${symbol}`);
            const response = await this.client.get(`/levels/${symbol}`, {
                params: {
                    days,
                    maxLevels,
                    swingWindow,
                    toleranceFactor
                }
            });
            return response.data;
        } catch (error) {
            this.logger.error(`Failed to fetch levels for ${symbol}:`, error.message);
            throw error;
        }
    }

    /**
     * Get comprehensive market data for a symbol (all endpoints)
     * @param {string} symbol - Ticker symbol
     * @returns {Promise<Object>} - Combined market data
     */
    async getComprehensiveData(symbol) {
        try {
            this.logger.info(`Fetching comprehensive data for ${symbol}`);

            const [price, levels] = await Promise.allSettled([
                this.getPrice(symbol),
                this.getLevels(symbol)
            ]);

            const result = {
                symbol: symbol,
                timestamp: new Date().toISOString(),
                price: price.status === 'fulfilled' ? price.value : null,
                levels: levels.status === 'fulfilled' ? levels.value : null,
                errors: []
            };

            if (price.status === 'rejected') {
                result.errors.push(`Price fetch failed: ${price.reason.message}`);
            }
            if (levels.status === 'rejected') {
                result.errors.push(`Levels fetch failed: ${levels.reason.message}`);
            }

            return result;
        } catch (error) {
            this.logger.error(`Failed to fetch comprehensive data for ${symbol}:`, error.message);
            throw error;
        }
    }

    /**
     * Get multiple symbols' price data
     * @param {string[]} symbols - Array of ticker symbols
     * @returns {Promise<Object>} - Map of symbol to price data
     */
    async getMultiplePrices(symbols) {
        try {
            this.logger.info(`Fetching prices for ${symbols.length} symbols`);

            const promises = symbols.map(symbol =>
                this.getPrice(symbol).catch(error => ({
                    symbol,
                    error: error.message
                }))
            );

            const results = await Promise.all(promises);

            const priceMap = {};
            results.forEach(result => {
                if (result.error) {
                    priceMap[result.symbol] = { error: result.error };
                } else {
                    priceMap[result.symbol] = result;
                }
            });

            return priceMap;
        } catch (error) {
            this.logger.error(`Failed to fetch multiple prices:`, error.message);
            throw error;
        }
    }

    /**
     * Check service health
     * @returns {Promise<boolean>}
     */
    async healthCheck() {
        try {
            // Try to fetch a common symbol as health check
            await this.getPrice('SPY');
            return true;
        } catch (error) {
            this.logger.error('Market data service health check failed:', error.message);
            return false;
        }
    }

    /**
     * Format price data for display
     * @param {PriceQuote} priceData
     * @returns {string}
     */
    formatPriceDisplay(priceData) {
        if (!priceData || priceData.error) {
            return `❌ ${priceData?.error || 'Price data unavailable'}`;
        }

        const { symbol, last, change, changePercent, volume, high, low } = priceData;
        const changeIcon = change >= 0 ? '📈' : '📉';
        const changeColor = change >= 0 ? '+' : '';

        return `${changeIcon} **${symbol}** $${last.toFixed(2)} (${changeColor}${changePercent?.toFixed(2) || '0.00'}%)
📊 Range: $${low?.toFixed(2) || 'N/A'} - $${high?.toFixed(2) || 'N/A'}
📈 Volume: ${volume ? this.formatVolume(volume) : 'N/A'}`;
    }

    /**
     * Format support/resistance levels for display
     * @param {SRResponse} levelsData
     * @returns {string}
     */
    formatLevelsDisplay(levelsData) {
        if (!levelsData || levelsData.error) {
            return `❌ ${levelsData?.error || 'Levels data unavailable'}`;
        }

        const { symbol, levels } = levelsData;
        if (!levels || levels.length === 0) {
            return `📊 **${symbol}** - No significant support/resistance levels detected`;
        }

        const supports = levels.filter(l => l.side === 'support').slice(0, 3);
        const resistances = levels.filter(l => l.side === 'resistance').slice(0, 3);

        let result = `📊 **${symbol} Key Levels**\n`;

        if (resistances.length > 0) {
            result += `🔴 **Resistance:** ${resistances.map(r => `$${r.price.toFixed(2)} (${r.touches} touches)`).join(', ')}\n`;
        }

        if (supports.length > 0) {
            result += `🟢 **Support:** ${supports.map(s => `$${s.price.toFixed(2)} (${s.touches} touches)`).join(', ')}`;
        }

        return result;
    }

    /**
     * Format volume with appropriate units
     * @param {number} volume
     * @returns {string}
     */
    formatVolume(volume) {
        if (volume >= 1e9) return `${(volume / 1e9).toFixed(1)}B`;
        if (volume >= 1e6) return `${(volume / 1e6).toFixed(1)}M`;
        if (volume >= 1e3) return `${(volume / 1e3).toFixed(1)}K`;
        return volume.toString();
    }
}

class MarketDataError extends Error {
    constructor(message, status, symbol) {
        super(message);
        this.name = 'MarketDataError';
        this.status = status;
        this.symbol = symbol;
    }
}

module.exports = { MarketDataService, MarketDataError };