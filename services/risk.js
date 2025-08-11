'use strict';

/**
 * RiskAssessmentService interface (no implementation).
 */
class RiskAssessmentService {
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

module.exports = { RiskAssessmentService };
