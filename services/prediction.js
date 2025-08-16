'use strict';

const constants = require('../src/config/constants');

/**
 * PredictionClient interface (no implementation).
 * Use to get ML model predictions for market movements, sentiment, etc.
 */
class PredictionClient {
    /**
     * @param {string} baseUrl
     * @param {{timeoutMs?:number, apiKey?:string}} [opts]
     */
    constructor(baseUrl, opts = {}) {
        this.baseUrl = baseUrl;
        this.timeoutMs = opts.timeoutMs ?? constants.SERVICE_TIMEOUTS.PREDICTION;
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
