'use strict';

const constants = require('../src/config/constants');

/**
 * RiskAssessmentClient interface (no implementation).
 * Use to assess risk for trades, portfolios, etc.
 */
class RiskAssessmentClient {
    /**
     * @param {string} baseUrl
     * @param {{timeoutMs?:number, apiKey?:string}} [opts]
     */
    constructor(baseUrl, opts = {}) {
        this.baseUrl = baseUrl;
        this.timeoutMs = opts.timeoutMs ?? constants.SERVICE_TIMEOUTS.RISK_ASSESSMENT;
        this.apiKey = opts.apiKey;
    }

    /**
     * @param {{trade:Object, market:Object, volatility?:number, correlations?:Object}} payload
     * @returns {Promise<import('./types').RiskAssessment>}
     */
    async assess(payload) {
        throw new Error('Not implemented: RiskAssessmentService.assess');
    }

    /**
     * @returns {Promise<import('./types').ServiceHealth>}
     */
    async healthCheck() {
        throw new Error('Not implemented: RiskAssessmentService.healthCheck');
    }
}

module.exports = { RiskAssessmentClient };
