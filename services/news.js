'use strict';

const constants = require('../src/config/constants');

/**
 * NewsClient interface (no implementation).
 * Use to get financial news, earnings, economic data, etc.
 */
class NewsClient {
    /**
     * @param {string} baseUrl
     * @param {{timeoutMs?:number, apiKey?:string}} [opts]
     */
    constructor(baseUrl, opts = {}) {
        this.baseUrl = baseUrl;
        this.timeoutMs = opts.timeoutMs ?? constants.SERVICE_TIMEOUTS.NEWS;
        this.apiKey = opts.apiKey;
    }

    /**
     * @param {string|string[]} symbols
     * @param {number} [count=5]
     * @returns {Promise<import('./types').NewsItem[]>}
     */
    async getLatestNews(symbols, count = 5) {
        throw new Error('Not implemented: NewsService.getLatestNews');
    }

    /**
     * @param {{from?:string, to?:string}} [window]
     * @returns {Promise<import('./types').EconEvent[]>}
     */
    async getEconomicCalendar(window = {}) {
        throw new Error('Not implemented: NewsService.getEconomicCalendar');
    }

    /**
     * @param {(news: import('./types').NewsItem) => void} onNews
     * @returns {Promise<void>}
     */
    async startStream(onNews) {
        throw new Error('Not implemented: NewsService.startStream');
    }

    /**
     * @returns {Promise<void>}
     */
    async stopStream() {
        throw new Error('Not implemented: NewsService.stopStream');
    }

    /**
     * @returns {Promise<import('./types').ServiceHealth>}
     */
    async healthCheck() {
        throw new Error('Not implemented: NewsService.healthCheck');
    }
}

module.exports = { NewsClient };
