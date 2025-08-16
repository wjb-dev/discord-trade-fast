// src/core/RateLimitManager.js
const config = require('../config');
const logger = require('./Logger');
const constants = require('../config/constants');

class RateLimitManager {
    constructor() {
        this.userCooldowns = new Map();
        this.requestCounts = new Map();
        this.rateLimitConfig = config.getRateLimitConfig();

        // Start cleanup timer
        this.startCleanupTimer();
    }

    /**
     * Check if user is within rate limit
     * @param {string} userId - Discord user ID
     * @returns {boolean} - True if request is allowed
     */
    checkRateLimit(userId) {
        const now = Date.now();
        const userRequests = this.requestCounts.get(userId) || {
            count: 0,
            resetTime: now + 60000
        };

        // Reset counter if time window expired
        if (now > userRequests.resetTime) {
            userRequests.count = 0;
            userRequests.resetTime = now + 60000;
        }

        // Check if user exceeded rate limit
        if (userRequests.count >= this.rateLimitConfig.maxRequestsPerMinute) {
            logger.logRateLimitHit({
                user: userId,
                limitType: 'requests_per_minute',
                currentCount: userRequests.count,
                limit: this.rateLimitConfig.maxRequestsPerMinute
            });
            return false;
        }

        // Increment counter
        userRequests.count++;
        this.requestCounts.set(userId, userRequests);
        return true;
    }

    /**
     * Check cooldown for user
     * @param {string} userId - Discord user ID
     * @returns {number} - Seconds remaining in cooldown (0 if no cooldown)
     */
    checkCooldown(userId) {
        const cooldownEnd = this.userCooldowns.get(userId);
        const now = Date.now();

        if (cooldownEnd && now < cooldownEnd) {
            const remainingSeconds = Math.ceil((cooldownEnd - now) / constants.TIME.ONE_SECOND);
            logger.logRateLimitHit({
                user: userId,
                limitType: 'cooldown',
                remainingSeconds
            });
            return remainingSeconds;
        }

        // Set new cooldown
        this.userCooldowns.set(userId, now + this.rateLimitConfig.cooldownTime);
        return 0;
    }

    /**
     * Check if user can make a request (combines rate limit and cooldown)
     * @param {string} userId - Discord user ID
     * @returns {Object} - { allowed: boolean, reason?: string, waitTime?: number }
     */
    canMakeRequest(userId) {
        // Check cooldown first
        const cooldownLeft = this.checkCooldown(userId);
        if (cooldownLeft > 0) {
            return {
                allowed: false,
                reason: 'cooldown',
                waitTime: cooldownLeft
            };
        }

        // Check rate limit
        if (!this.checkRateLimit(userId)) {
            return {
                allowed: false,
                reason: 'rate_limit',
                waitTime: constants.TIME.ONE_MINUTE / constants.TIME.ONE_SECOND // 1 minute window
            };
        }

        return { allowed: true };
    }

    /**
     * Get rate limit status for user
     * @param {string} userId - Discord user ID
     * @returns {Object} - Rate limit information
     */
    getRateLimitStatus(userId) {
        const now = Date.now();
        const userRequests = this.requestCounts.get(userId);
        const cooldownEnd = this.userCooldowns.get(userId);

        return {
            requestsThisMinute: userRequests?.count || 0,
            maxRequestsPerMinute: this.rateLimitConfig.maxRequestsPerMinute,
            cooldownEndsAt: cooldownEnd || null,
            cooldownRemaining: cooldownEnd && now < cooldownEnd ?
                Math.ceil((cooldownEnd - now) / constants.TIME.ONE_SECOND) : 0
        };
    }

    /**
     * Reset rate limits for a user (admin function)
     * @param {string} userId - Discord user ID
     */
    resetUserLimits(userId) {
        this.userCooldowns.delete(userId);
        this.requestCounts.delete(userId);
        logger.info('Rate limits reset for user', { userId });
    }

    /**
     * Get global rate limit statistics
     * @returns {Object} - Global statistics
     */
    getGlobalStats() {
        return {
            totalUsersTracked: this.userCooldowns.size + this.requestCounts.size,
            usersOnCooldown: Array.from(this.userCooldowns.values())
                .filter(end => Date.now() < end).length,
            usersWithActiveRequests: this.requestCounts.size,
            config: this.rateLimitConfig
        };
    }

    /**
     * Start cleanup timer to remove expired entries
     */
    startCleanupTimer() {
        setInterval(() => {
            this.cleanup();
        }, 60000); // Every minute
    }

    /**
     * Clean up expired entries
     */
    cleanup() {
        const now = Date.now();
        let cleanedCooldowns = 0;
        let cleanedRequests = 0;

        // Clean expired cooldowns
        for (const [userId, endTime] of this.userCooldowns.entries()) {
            if (now > endTime) {
                this.userCooldowns.delete(userId);
                cleanedCooldowns++;
            }
        }

        // Clean expired request counters
        for (const [userId, data] of this.requestCounts.entries()) {
            if (now > data.resetTime && data.count === 0) {
                this.requestCounts.delete(userId);
                cleanedRequests++;
            }
        }

        if (cleanedCooldowns > 0 || cleanedRequests > 0) {
            logger.debug('Rate limit cleanup completed', {
                cleanedCooldowns,
                cleanedRequests,
                remainingCooldowns: this.userCooldowns.size,
                remainingRequests: this.requestCounts.size
            });
        }
    }

    /**
     * Set custom rate limit for specific user (VIP users, etc.)
     * @param {string} userId - Discord user ID
     * @param {Object} limits - Custom limits
     */
    setCustomLimits(userId, limits) {
        // This could be extended to support per-user custom limits
        // For now, just log the request
        logger.info('Custom rate limits requested', { userId, limits });
        // TODO: Implement custom per-user limits
    }
}

module.exports = RateLimitManager;