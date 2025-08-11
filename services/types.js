'use strict';

/**
 * Shared typedefs for service interfaces (JSDoc only, no logic).
 */

/**
 * @typedef {Object} PriceQuote
 * @property {string} symbol
 * @property {number} last
 * @property {number} [open]
 * @property {number} [high]
 * @property {number} [low]
 * @property {number} [prevClose]
 * @property {number} [volume]
 * @property {number} [change]
 * @property {number} [changePercent]
 * @property {string} [currency]
 * @property {string} ts ISO timestamp
 */

/**
 * @typedef {Object} TechnicalIndicators
 * @property {number} [rsi]
 * @property {{macd?: number, signal?: number, hist?: number}} [macd]
 * @property {{sma50?: number, sma200?: number, ema20?: number, ema50?: number}} [ma]
 * @property {{support?: number[], resistance?: number[]}} [levels]
 * @property {{timeframe?: string}} [meta]
 */

/**
 * @typedef {Object} NewsItem
 * @property {string} id
 * @property {string} headline
 * @property {string} [summary]
 * @property {string} url
 * @property {string} source
 * @property {string} publishedAt ISO timestamp
 * @property {string[]} [symbols]
 * @property {'low'|'medium'|'high'} [impact]
 */

/**
 * @typedef {Object} EconEvent
 * @property {string} date ISO date
 * @property {string} [time] e.g., "08:30"
 * @property {string} [tz] e.g., "America/New_York"
 * @property {string} event e.g., "CPI (YoY)"
 * @property {string|number} [actual]
 * @property {string|number} [consensus]
 * @property {string|number} [previous]
 * @property {string|number} [revision]
 * @property {'low'|'medium'|'high'} [impact]
 */

/**
 * @typedef {Object} SentimentScore
 * @property {string} [symbol]
 * @property {number} score range [-1, 1]
 * @property {'bearish'|'neutral'|'bullish'} label
 * @property {number} confidence range [0,1]
 * @property {Object<string, number>} [dimensions] optional sub-dimensions (fear, greed, etc.)
 */

/**
 * @typedef {Object} MarketOverview
 * @property {Object<string, {last:number, changePercent:number}>} [indices] e.g., SPX, NDX, RUT
 * @property {number} [vix]
 * @property {Object<string, number>} [rates] e.g., {US02Y, US10Y, US30Y}
 * @property {{advancers?:number, decliners?:number}} [breadth]
 * @property {'risk_on'|'risk_off'|'mixed'} [regime]
 * @property {string} [ts] ISO timestamp
 */

/**
 * @typedef {Object} Prediction
 * @property {'up'|'down'|'neutral'} direction
 * @property {number} confidence range [0,1]
 * @property {string} horizon e.g., "1D", "1W"
 * @property {string} [rationale]
 */

/**
 * @typedef {Object} RiskAssessment
 * @property {'low'|'medium'|'high'|'unknown'} level
 * @property {number} [score] 0-100
 * @property {string[]} [recommendations]
 * @property {Object} [details] free-form fields (e.g., atr, volRegime)
 */

/**
 * @typedef {Object} ServiceHealth
 * @property {'ok'|'degraded'|'down'} status
 * @property {number} [latencyMs]
 * @property {string} lastChecked ISO timestamp
 * @property {Object} [details]
 */

module.exports = {};
