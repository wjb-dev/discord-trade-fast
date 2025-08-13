// src/core/SharedUtils.js
const logger = require('./Logger');

class SharedUtils {
    /**
     * Create standardized stats collector for components
     */
    static createStatsCollector(componentName, customStats = {}) {
        return {
            componentName,
            startTime: Date.now(),
            counters: {
                requests: 0,
                successes: 0,
                errors: 0,
                ...customStats
            },

            increment(counter, amount = 1) {
                if (this.counters.hasOwnProperty(counter)) {
                    this.counters[counter] += amount;
                }
            },

            getStats() {
                const uptime = Date.now() - this.startTime;
                const successRate = this.counters.requests > 0 ?
                    (this.counters.successes / this.counters.requests * 100).toFixed(2) + '%' : '100%';

                return {
                    component: this.componentName,
                    uptime: Math.floor(uptime / 1000),
                    successRate,
                    ...this.counters
                };
            }
        };
    }

    /**
     * Create standardized cleanup scheduler
     */
    static createCleanupScheduler(components, interval = 60000) {
        const cleanupTimer = setInterval(() => {
            components.forEach(component => {
                if (component && typeof component.cleanup === 'function') {
                    try {
                        component.cleanup();
                    } catch (error) {
                        logger.warn(`Cleanup failed for component:`, error);
                    }
                }
            });
        }, interval);

        return {
            stop: () => clearInterval(cleanupTimer),
            addComponent: (component) => components.push(component)
        };
    }

    /**
     * Standardized error formatter
     */
    static formatError(error, context = {}) {
        return {
            message: error.message,
            code: error.code || 'UNKNOWN',
            timestamp: new Date().toISOString(),
            context,
            stack: error.stack
        };
    }

    /**
     * Create common validation helpers
     */
    static createValidator() {
        return {
            isValidTicker(ticker) {
                if (!ticker || typeof ticker !== 'string') return false;
                if (ticker.length < 1 || ticker.length > 6) return false;
                if (!/^[A-Z]+$/.test(ticker)) return false;

                const commonWords = ['THE', 'AND', 'OR', 'FOR', 'TO', 'IN', 'ON', 'AT', 'BY'];
                return !commonWords.includes(ticker);
            },

            isValidChannelId(channelId) {
                return channelId && typeof channelId === 'string' && /^\d+$/.test(channelId);
            },

            sanitizeQuery(query) {
                if (!query || typeof query !== 'string') return '';
                return query.trim().slice(0, 500); // Limit length
            }
        };
    }

    /**
     * Performance measurement utilities
     */
    static createPerformanceTracker() {
        const measurements = new Map();

        return {
            start(label) {
                measurements.set(label, Date.now());
            },

            end(label) {
                const start = measurements.get(label);
                if (start) {
                    const duration = Date.now() - start;
                    measurements.delete(label);
                    return duration;
                }
                return 0;
            },

            measure(label, fn) {
                this.start(label);
                const result = fn();
                const duration = this.end(label);

                if (result && typeof result.then === 'function') {
                    return result.finally(() => {
                        logger.debug(`Performance: ${label} took ${duration}ms`);
                    });
                } else {
                    logger.debug(`Performance: ${label} took ${duration}ms`);
                    return result;
                }
            }
        };
    }
}

module.exports = SharedUtils;