'use strict';

/**
 * PredictionModelService interface (no implementation).
 */
class PredictionModelService {
    /**
     * @param {string} baseUrl
     * @param {{timeoutMs?:number, apiKey?:string}} [opts]
     */
    constructor(baseUrl, opts = {}) {
        this.baseUrl = baseUrl;
        this.timeoutMs = opts.timeoutMs ?? 15000;
        this.apiKey = opts.apiKey;
    }

    /**
     * @param {{symbol:string, timeframe:string, features?:Object}} payload
     * @returns {Promise<import('./types').Prediction>}
     */
    async predict(payload) {
        throw new Error('Not implemented: PredictionModelService.predict');
    }

    /**
     * @returns {Promise<import('./types').ServiceHealth>}
     */
    async healthCheck() {
        throw new Error('Not implemented: PredictionModelService.healthCheck');
    }
}

module.exports = { PredictionModelService };
