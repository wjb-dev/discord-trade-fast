'use strict';

const constants = require('../src/config/constants');

/**
 * TechnicalAnalysisClient interface (no implementation).
 * Use to get technical indicators, chart patterns, etc.
 */
class TechnicalAnalysisClient {
    /**
     * @param {string} baseUrl
     * @param {{timeoutMs?:number, apiKey?:string}} [opts]
     */
    constructor(baseUrl, opts = {}) {
        this.baseUrl = baseUrl;
        this.timeoutMs = opts.timeoutMs ?? constants.SERVICE_TIMEOUTS.TECHNICAL_ANALYSIS;
        this.apiKey = opts.apiKey;
    }

    /**
     * @param {string} symbol
     * @param {string} [timeframe='1D']
     * @returns {Promise<import('./types').TechnicalIndicators>}
     */
    async getIndicators(symbol, timeframe = '1D') {
        throw new Error('Not implemented: TechnicalAnalysisService.getIndicators');
    }

    /**
     * @param {string[]|string} symbols
     * @returns {Promise<Array<{symbol:string, alert:string, meta?:Object}>>}
     */
    async getActiveAlerts(symbols) {
        throw new Error('Not implemented: TechnicalAnalysisService.getActiveAlerts');
    }

    /**
     * @returns {Promise<import('./types').ServiceHealth>}
     */
    async healthCheck() {
        throw new Error('Not implemented: TechnicalAnalysisService.healthCheck');
    }
}

module.exports = { TechnicalAnalysisClient };
