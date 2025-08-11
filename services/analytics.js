'use strict';

/**
 * AnalyticsClient interface (no implementation).
 * Use to log query analytics, insight metrics, costs, etc.
 */
class AnalyticsClient {
    /**
     * @param {string} baseUrl
     * @param {{timeoutMs?:number, apiKey?:string}} [opts]
     */
    constructor(baseUrl, opts = {}) {
        this.baseUrl = baseUrl;
        this.timeoutMs = opts.timeoutMs ?? 5000;
        this.apiKey = opts.apiKey;
    }

    /**
     * @param {string} eventName
     * @param {Object} payload
     * @returns {Promise<void>}
     */
    async log(eventName, payload) {
        throw new Error('Not implemented: AnalyticsClient.log');
    }

    /**
     * @returns {Promise<import('./types').ServiceHealth>}
     */
    async healthCheck() {
        throw new Error('Not implemented: AnalyticsClient.healthCheck');
    }
}

module.exports = { AnalyticsClient };
