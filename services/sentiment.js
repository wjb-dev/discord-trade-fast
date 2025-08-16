'use strict';

const constants = require('../src/config/constants');

/**
 * SentimentAnalysisClient interface (no implementation).
 * Use to analyze sentiment from news, social media, etc.
 */
class SentimentAnalysisClient {
    /**
     * @param {string} baseUrl
     * @param {{timeoutMs?:number, apiKey?:string}} [opts]
     */
    constructor(baseUrl, opts = {}) {
        this.baseUrl = baseUrl;
        this.timeoutMs = opts.timeoutMs ?? constants.SERVICE_TIMEOUTS.SENTIMENT;
        this.apiKey = opts.apiKey;
    }

    /**
     * @param {{text:string, symbol?:string, context?:string}} payload
     * @returns {Promise<import('./types').SentimentScore>}
     */
    async analyze(payload) {
        throw new Error('Not implemented: SentimentAnalysisService.analyze');
    }

    /**
     * @param {string} symbol
     * @returns {Promise<import('./types').SentimentScore>}
     */
    async getMarketSentiment(symbol) {
        throw new Error('Not implemented: SentimentAnalysisService.getMarketSentiment');
    }

    /**
     * @param {(update: {symbol:string, score:number, label:string, ts:string}) => void} onUpdate
     * @returns {Promise<void>}
     */
    async startSocialStream(onUpdate) {
        throw new Error('Not implemented: SentimentAnalysisService.startSocialStream');
    }

    /**
     * @returns {Promise<void>}
     */
    async stopSocialStream() {
        throw new Error('Not implemented: SentimentAnalysisService.stopSocialStream');
    }

    /**
     * @returns {Promise<import('./types').ServiceHealth>}
     */
    async healthCheck() {
        throw new Error('Not implemented: SentimentAnalysisService.healthCheck');
    }
}

module.exports = { SentimentAnalysisClient };
