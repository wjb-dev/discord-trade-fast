'use strict';

/**
 * TechnicalAnalysisService interface (no implementation).
 */
class TechnicalAnalysisService {
    /**
     * @param {string} baseUrl
     * @param {{timeoutMs?:number, apiKey?:string}} [opts]
     */
    constructor(baseUrl, opts = {}) {
        this.baseUrl = baseUrl;
        this.timeoutMs = opts.timeoutMs ?? 12000;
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

module.exports = { TechnicalAnalysisService };
