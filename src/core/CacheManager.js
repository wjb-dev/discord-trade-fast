// src/core/CacheManager.js
const constants = require('../config/constants');
const logger = require('./Logger');

class CacheManager {
    constructor() {
        // Multi-tier caching system
        this.hotCache = new Map();    // 30 seconds - active discussions
        this.warmCache = new Map();   // 5 minutes - recent queries
        this.coldCache = new Map();   // 30 minutes - insights/analysis

        this.stats = {
            hits: { hot: 0, warm: 0, cold: 0 },
            misses: 0,
            sets: 0
        };

        this.startCleanupTimer();
    }

    /**
     * Generate cache key from query and context
     */
    generateKey(query, channelId, context = {}) {
        const normalized = query.toLowerCase().trim();
        const contextHash = this.hashContext(context);
        return `${channelId}:${normalized}:${contextHash}`;
    }

    /**
     * Get cached response with tier checking
     */
    async get(key, type = 'warm') {
        // Check hot cache first (most recent)
        if (this.hotCache.has(key)) {
            this.stats.hits.hot++;
            const cached = this.hotCache.get(key);
            if (this.isValid(cached, constants.CACHE_TTL.PRICE_DATA)) { // 30 seconds
                return cached.data;
            }
            this.hotCache.delete(key);
        }

        // Check warm cache
        if (type !== 'hot' && this.warmCache.has(key)) {
            this.stats.hits.warm++;
            const cached = this.warmCache.get(key);
            if (this.isValid(cached, constants.CACHE_TTL.INSIGHTS)) { // 5 minutes
                // Promote to hot cache
                this.hotCache.set(key, cached);
                return cached.data;
            }
            this.warmCache.delete(key);
        }

        // Check cold cache
        if (type === 'cold' && this.coldCache.has(key)) {
            this.stats.hits.cold++;
            const cached = this.coldCache.get(key);
            if (this.isValid(cached, constants.TIME.THIRTY_MINUTES)) { // 30 minutes
                return cached.data;
            }
            this.coldCache.delete(key);
        }

        this.stats.misses++;
        return null;
    }

    /**
     * Set cached response in appropriate tier
     */
    set(key, data, type = 'warm') {
        this.stats.sets++;
        const cacheEntry = {
            data,
            timestamp: Date.now(),
            type
        };

        switch (type) {
            case 'hot':
                this.hotCache.set(key, cacheEntry);
                break;
            case 'cold':
                this.coldCache.set(key, cacheEntry);
                break;
            case 'warm':
            default:
                this.warmCache.set(key, cacheEntry);
        }

        // Maintain cache size limits
        this.enforceSizeLimits();
    }

    /**
     * Smart cache for tool results
     */
    cacheToolResult(toolName, args, result) {
        const toolKey = `tool:${toolName}:${this.hashContext(args)}`;
        const ttl = this.getToolCacheTTL(toolName);

        this.set(toolKey, result, ttl > constants.CACHE_TTL.INSIGHTS ? 'cold' : 'warm');
    }

    /**
     * Get cached tool result
     */
    getCachedToolResult(toolName, args) {
        const toolKey = `tool:${toolName}:${this.hashContext(args)}`;
        const ttl = this.getToolCacheTTL(toolName);

        return this.get(toolKey, ttl > constants.CACHE_TTL.INSIGHTS ? 'cold' : 'warm');
    }

    getToolCacheTTL(toolName) {
        const ttls = {
            'get_price': constants.CACHE_TTL.PRICE_DATA,           // 30 seconds
            'get_comprehensive_data': constants.TIME.ONE_MINUTE,   // 1 minute
            'web_search': constants.CACHE_TTL.WEB_SEARCH,         // 5 minutes
            'get_chat_history': constants.CACHE_TTL.CHAT_HISTORY, // 30 seconds
            'get_channel_context': constants.TIME.ONE_MINUTE,     // 1 minute
        };
        return ttls[toolName] || constants.CACHE_TTL.INSIGHTS; // 5 minute default
    }

    isValid(cached, maxAge) {
        return Date.now() - cached.timestamp < maxAge;
    }

    hashContext(context) {
        return JSON.stringify(context).slice(0, 50);
    }

    enforceSizeLimits() {
        const limits = { hot: 50, warm: 200, cold: 500 };

        if (this.hotCache.size > limits.hot) {
            const oldest = Array.from(this.hotCache.entries())
                .sort((a, b) => a[1].timestamp - b[1].timestamp)
                .slice(0, 10);
            oldest.forEach(([key]) => this.hotCache.delete(key));
        }

        if (this.warmCache.size > limits.warm) {
            const oldest = Array.from(this.warmCache.entries())
                .sort((a, b) => a[1].timestamp - b[1].timestamp)
                .slice(0, 20);
            oldest.forEach(([key]) => this.warmCache.delete(key));
        }

        if (this.coldCache.size > limits.cold) {
            const oldest = Array.from(this.coldCache.entries())
                .sort((a, b) => a[1].timestamp - b[1].timestamp)
                .slice(0, 50);
            oldest.forEach(([key]) => this.coldCache.delete(key));
        }
    }

    startCleanupTimer() {
        setInterval(() => {
            this.cleanup();
        }, constants.TIME.ONE_MINUTE); // Every minute
    }

    cleanup() {
        const now = Date.now();
        let cleaned = 0;

        // Clean hot cache (30 seconds)
        for (const [key, value] of this.hotCache.entries()) {
            if (now - value.timestamp > constants.CACHE_TTL.PRICE_DATA) {
                this.hotCache.delete(key);
                cleaned++;
            }
        }

        // Clean warm cache (5 minutes)
        for (const [key, value] of this.warmCache.entries()) {
            if (now - value.timestamp > constants.CACHE_TTL.INSIGHTS) {
                this.warmCache.delete(key);
                cleaned++;
            }
        }

        // Clean cold cache (30 minutes)
        for (const [key, value] of this.coldCache.entries()) {
            if (now - value.timestamp > constants.TIME.THIRTY_MINUTES) {
                this.coldCache.delete(key);
                cleaned++;
            }
        }

        if (cleaned > 0) {
            logger.debug(`Cache cleanup: removed ${cleaned} expired entries`);
        }
    }

    getStats() {
        const total = this.stats.hits.hot + this.stats.hits.warm +
            this.stats.hits.cold + this.stats.misses;

        return {
            ...this.stats,
            hitRate: total > 0 ? ((this.stats.hits.hot + this.stats.hits.warm + this.stats.hits.cold) / total * 100).toFixed(2) + '%' : '0%',
            sizes: {
                hot: this.hotCache.size,
                warm: this.warmCache.size,
                cold: this.coldCache.size
            }
        };
    }
}

module.exports = CacheManager;