// src/core/MemoryOptimizer.js - Automatic memory management
const logger = require('./Logger');

class MemoryOptimizer {
    constructor(components = [], options = {}) {
        this.components = components;
        this.options = {
            checkInterval: options.checkInterval || 30000, // 30 seconds
            heapThreshold: options.heapThreshold || 0.8,    // 80% heap usage
            rssThreshold: options.rssThreshold || 1.5,      // 1.5GB RSS
            forceGCThreshold: options.forceGCThreshold || 0.9, // 90% for forced GC
            cleanupAggressive: options.cleanupAggressive || false,
            enableLogging: options.enableLogging !== false
        };

        this.stats = {
            optimizations: 0,
            memoryFreed: 0,
            gcTriggers: 0,
            cleanupOperations: 0,
            lastOptimization: 0,
            peakMemoryUsage: 0,
            avgMemoryUsage: 0,
            memoryLeaksDetected: 0
        };

        this.memoryHistory = [];
        this.isOptimizing = false;
        this.monitoring = false;

        // Component-specific cleanup strategies
        this.cleanupStrategies = new Map([
            ['ChatHistoryManager', this.cleanupChatHistory.bind(this)],
            ['AIProcessor', this.cleanupAIProcessor.bind(this)],
            ['ContextManager', this.cleanupContextManager.bind(this)],
            ['QueryBatcher', this.cleanupQueryBatcher.bind(this)],
            ['InsightsGenerator', this.cleanupInsightsGenerator.bind(this)]
        ]);

        logger.info('MemoryOptimizer initialized', {
            components: this.components.length,
            checkInterval: this.options.checkInterval,
            heapThreshold: this.options.heapThreshold,
            rssThreshold: this.options.rssThreshold
        });
    }

    /**
     * Start memory monitoring
     */
    startMonitoring() {
        if (this.monitoring) return;

        this.monitoring = true;
        this.monitoringInterval = setInterval(() => {
            this.checkMemoryUsage();
        }, this.options.checkInterval);

        logger.info('Memory monitoring started');
    }

    /**
     * Stop memory monitoring
     */
    stopMonitoring() {
        if (!this.monitoring) return;

        this.monitoring = false;
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringInterval = null;
        }

        logger.info('Memory monitoring stopped');
    }

    /**
     * Check current memory usage and optimize if needed
     */
    checkMemoryUsage() {
        const usage = process.memoryUsage();
        const timestamp = Date.now();

        // Calculate usage percentages
        const heapUsage = usage.heapUsed / usage.heapTotal;
        const rssUsageGB = usage.rss / (1024 * 1024 * 1024);

        // Update memory history
        this.updateMemoryHistory({
            timestamp,
            heapUsed: usage.heapUsed,
            heapTotal: usage.heapTotal,
            rss: usage.rss,
            external: usage.external,
            heapUsage,
            rssUsageGB
        });

        // Update peak memory usage
        if (usage.rss > this.stats.peakMemoryUsage) {
            this.stats.peakMemoryUsage = usage.rss;
        }

        if (this.options.enableLogging && this.stats.optimizations % 10 === 0) {
            logger.debug('Memory usage check', {
                heapUsed: `${(usage.heapUsed / 1024 / 1024).toFixed(2)}MB`,
                heapTotal: `${(usage.heapTotal / 1024 / 1024).toFixed(2)}MB`,
                heapUsage: `${(heapUsage * 100).toFixed(2)}%`,
                rss: `${rssUsageGB.toFixed(2)}GB`,
                external: `${(usage.external / 1024 / 1024).toFixed(2)}MB`
            });
        }

        // Check if optimization is needed
        const needsOptimization = this.needsOptimization(heapUsage, rssUsageGB);
        const needsAggressiveCleanup = this.needsAggressiveCleanup(heapUsage, rssUsageGB);

        if (needsAggressiveCleanup) {
            this.optimizeMemory('aggressive');
        } else if (needsOptimization) {
            this.optimizeMemory('standard');
        }

        // Detect potential memory leaks
        this.detectMemoryLeaks();
    }

    /**
     * Check if memory optimization is needed
     * @param {number} heapUsage - Heap usage percentage
     * @param {number} rssUsageGB - RSS usage in GB
     * @returns {boolean} - True if optimization needed
     */
    needsOptimization(heapUsage, rssUsageGB) {
        return heapUsage > this.options.heapThreshold ||
            rssUsageGB > this.options.rssThreshold;
    }

    /**
     * Check if aggressive cleanup is needed
     * @param {number} heapUsage - Heap usage percentage
     * @param {number} rssUsageGB - RSS usage in GB
     * @returns {boolean} - True if aggressive cleanup needed
     */
    needsAggressiveCleanup(heapUsage, rssUsageGB) {
        return heapUsage > this.options.forceGCThreshold ||
            rssUsageGB > this.options.rssThreshold * 1.5;
    }

    /**
     * Optimize memory usage across components
     * @param {string} level - Optimization level: 'standard' or 'aggressive'
     */
    async optimizeMemory(level = 'standard') {
        if (this.isOptimizing) return;

        this.isOptimizing = true;
        this.stats.optimizations++;
        this.stats.lastOptimization = Date.now();

        const startUsage = process.memoryUsage();

        logger.info(`Starting ${level} memory optimization...`, {
            currentRSS: `${(startUsage.rss / 1024 / 1024).toFixed(2)}MB`,
            currentHeap: `${(startUsage.heapUsed / 1024 / 1024).toFixed(2)}MB`
        });

        try {
            // 1. Clean up component caches
            await this.cleanupComponentCaches(level);

            // 2. Optimize data structures
            await this.optimizeDataStructures(level);

            // 3. Force garbage collection if needed
            if (level === 'aggressive' || startUsage.heapUsed / startUsage.heapTotal > 0.85) {
                this.triggerGarbageCollection();
            }

            // 4. Wait a moment for GC to complete
            await this.waitForGC();

            // 5. Report results
            const endUsage = process.memoryUsage();
            const memoryFreed = startUsage.rss - endUsage.rss;
            this.stats.memoryFreed += Math.max(0, memoryFreed);

            logger.info(`${level} memory optimization completed`, {
                memoryFreed: `${(memoryFreed / 1024 / 1024).toFixed(2)}MB`,
                rssAfter: `${(endUsage.rss / 1024 / 1024).toFixed(2)}MB`,
                heapAfter: `${(endUsage.heapUsed / 1024 / 1024).toFixed(2)}MB`,
                improvement: `${((memoryFreed / startUsage.rss) * 100).toFixed(1)}%`
            });

        } catch (error) {
            logger.error('Memory optimization failed:', error);
        } finally {
            this.isOptimizing = false;
        }
    }

    /**
     * Clean up caches in all components
     * @param {string} level - Cleanup level
     */
    async cleanupComponentCaches(level) {
        this.stats.cleanupOperations++;

        const cleanupPromises = this.components.map(async component => {
            try {
                const componentName = component.constructor.name;

                // Use specific cleanup strategy if available
                if (this.cleanupStrategies.has(componentName)) {
                    await this.cleanupStrategies.get(componentName)(component, level);
                } else if (component && typeof component.cleanup === 'function') {
                    await component.cleanup();
                }

            } catch (error) {
                logger.warn(`Component cleanup failed for ${component.constructor?.name}:`, error.message);
            }
        });

        await Promise.allSettled(cleanupPromises);
    }

    /**
     * Optimize data structures across components
     * @param {string} level - Optimization level
     */
    async optimizeDataStructures(level) {
        this.components.forEach(component => {
            try {
                this.optimizeComponentDataStructures(component, level);
            } catch (error) {
                logger.warn('Data structure optimization failed:', error.message);
            }
        });
    }

    /**
     * Optimize data structures for a specific component
     * @param {Object} component - Component to optimize
     * @param {string} level - Optimization level
     */
    optimizeComponentDataStructures(component, level) {
        const componentName = component.constructor.name;

        // Optimize Maps and Sets
        this.optimizeMapStructures(component, level);

        // Clear large arrays if aggressive
        if (level === 'aggressive') {
            this.optimizeArrayStructures(component);
        }

        // Component-specific optimizations
        switch (componentName) {
            case 'ChatHistoryManager':
                this.optimizeChatHistory(component, level);
                break;
            case 'AIProcessor':
                this.optimizeAIProcessor(component, level);
                break;
            case 'ContextManager':
                this.optimizeContextManager(component, level);
                break;
        }
    }

    /**
     * Optimize Map and Set structures in component
     * @param {Object} component - Component to optimize
     * @param {string} level - Optimization level
     */
    optimizeMapStructures(component, level) {
        const maxSizes = level === 'aggressive' ?
            { chatHistory: 500, expandableResponses: 25, insightsCache: 20 } :
            { chatHistory: 1000, expandableResponses: 50, insightsCache: 30 };

        Object.keys(component).forEach(key => {
            const value = component[key];

            if (value instanceof Map) {
                this.optimizeMap(value, key, maxSizes[key] || 100);
            } else if (value instanceof Set) {
                this.optimizeSet(value, key, maxSizes[key] || 50);
            }
        });
    }

    /**
     * Optimize a Map by removing oldest entries
     * @param {Map} map - Map to optimize
     * @param {string} mapName - Name of the map
     * @param {number} maxSize - Maximum allowed size
     */
    optimizeMap(map, mapName, maxSize) {
        if (map.size <= maxSize) return;

        const toRemove = map.size - maxSize;
        const entries = Array.from(map.entries());

        // Try to remove oldest entries (assumes timestamp-based values)
        const entriesToRemove = this.selectEntriesForRemoval(entries, toRemove);

        entriesToRemove.forEach(([key]) => {
            map.delete(key);
        });

        if (this.options.enableLogging) {
            logger.debug(`Optimized ${mapName}: removed ${toRemove} entries, size now ${map.size}`);
        }
    }

    /**
     * Select entries for removal from a Map
     * @param {Array} entries - Map entries
     * @param {number} toRemove - Number of entries to remove
     * @returns {Array} - Entries to remove
     */
    selectEntriesForRemoval(entries, toRemove) {
        // Try to sort by timestamp if available
        try {
            const sortedEntries = entries.sort((a, b) => {
                const timestampA = this.extractTimestamp(a[1]);
                const timestampB = this.extractTimestamp(b[1]);
                return timestampA - timestampB; // Oldest first
            });
            return sortedEntries.slice(0, toRemove);
        } catch {
            // Fallback: remove first entries
            return entries.slice(0, toRemove);
        }
    }

    /**
     * Extract timestamp from value for sorting
     * @param {any} value - Value to extract timestamp from
     * @returns {number} - Timestamp or 0
     */
    extractTimestamp(value) {
        if (typeof value === 'object' && value !== null) {
            return value.timestamp || value.createdAt || value.lastActivity || 0;
        }
        return 0;
    }

    /**
     * Optimize Set by removing elements
     * @param {Set} set - Set to optimize
     * @param {string} setName - Name of the set
     * @param {number} maxSize - Maximum allowed size
     */
    optimizeSet(set, setName, maxSize) {
        if (set.size <= maxSize) return;

        const toRemove = set.size - maxSize;
        const values = Array.from(set.values());

        // Remove oldest/least important values
        values.slice(0, toRemove).forEach(value => {
            set.delete(value);
        });

        if (this.options.enableLogging) {
            logger.debug(`Optimized ${setName}: removed ${toRemove} entries, size now ${set.size}`);
        }
    }

    /**
     * Optimize array structures
     * @param {Object} component - Component to optimize
     */
    optimizeArrayStructures(component) {
        Object.keys(component).forEach(key => {
            const value = component[key];

            if (Array.isArray(value) && value.length > 1000) {
                // Keep only recent entries for large arrays
                const keepCount = Math.floor(value.length * 0.7);
                component[key] = value.slice(-keepCount);

                if (this.options.enableLogging) {
                    logger.debug(`Optimized array ${key}: reduced from ${value.length} to ${component[key].length}`);
                }
            }
        });
    }

    /**
     * Component-specific cleanup strategies
     */

    async cleanupChatHistory(component, level) {
        if (component.chatHistory instanceof Map) {
            const maxChannels = level === 'aggressive' ? 50 : 100;
            const maxMessagesPerChannel = level === 'aggressive' ? 500 : 1000;

            // Remove least active channels if too many
            if (component.chatHistory.size > maxChannels) {
                const channels = Array.from(component.chatHistory.entries())
                    .sort((a, b) => (a[1].length || 0) - (b[1].length || 0))
                    .slice(0, component.chatHistory.size - maxChannels);

                channels.forEach(([channelId]) => {
                    component.chatHistory.delete(channelId);
                });
            }

            // Trim message history per channel
            for (const [channelId, messages] of component.chatHistory.entries()) {
                if (Array.isArray(messages) && messages.length > maxMessagesPerChannel) {
                    messages.splice(0, messages.length - maxMessagesPerChannel);
                }
            }
        }

        // Clean context analysis cache more aggressively
        if (component.contextAnalysis instanceof Map) {
            const maxAge = level === 'aggressive' ? 60000 : 120000; // 1-2 minutes
            const now = Date.now();

            for (const [channelId, data] of component.contextAnalysis.entries()) {
                if (data && now - (data.timestamp || 0) > maxAge) {
                    component.contextAnalysis.delete(channelId);
                }
            }
        }
    }

    async cleanupAIProcessor(component, level) {
        // Clean expandable responses more aggressively
        if (component.expandableResponses instanceof Map) {
            const maxAge = level === 'aggressive' ? 120000 : 300000; // 2-5 minutes
            const now = Date.now();

            for (const [messageId, data] of component.expandableResponses.entries()) {
                if (data && now - (data.timestamp || 0) > maxAge) {
                    component.expandableResponses.delete(messageId);
                }
            }
        }

        // Clean channel expandables
        if (component.channelExpandables instanceof Map) {
            for (const [channelId, messageIds] of component.channelExpandables.entries()) {
                if (Array.isArray(messageIds)) {
                    const validIds = messageIds.filter(id =>
                        component.expandableResponses?.has(id)
                    );
                    component.channelExpandables.set(channelId, validIds.slice(-10)); // Keep only last 10
                }
            }
        }
    }

    async cleanupContextManager(component, level) {
        if (component.conversationThreads instanceof Map) {
            const maxAge = level === 'aggressive' ? 3600000 : 7200000; // 1-2 hours
            const now = Date.now();

            for (const [channelId, thread] of component.conversationThreads.entries()) {
                if (thread && now - (thread.lastActivity || 0) > maxAge) {
                    component.conversationThreads.delete(channelId);
                    component.topicTransitions?.delete(channelId);
                }
            }
        }
    }

    async cleanupQueryBatcher(component, level) {
        // Clear any pending queries that are too old
        if (Array.isArray(component.pendingQueries)) {
            const maxAge = level === 'aggressive' ? 5000 : 10000; // 5-10 seconds
            const now = Date.now();

            component.pendingQueries = component.pendingQueries.filter(query =>
                now - (query.timestamp || 0) < maxAge
            );
        }
    }

    async cleanupInsightsGenerator(component, level) {
        // Clean insights cache
        if (component.insightsCache instanceof Map) {
            const maxAge = level === 'aggressive' ? 300000 : 600000; // 5-10 minutes
            const now = Date.now();

            for (const [key, data] of component.insightsCache.entries()) {
                if (data && now - (data.timestamp || 0) > maxAge) {
                    component.insightsCache.delete(key);
                }
            }
        }
    }

    /**
     * Trigger garbage collection if available
     */
    triggerGarbageCollection() {
        if (global.gc) {
            this.stats.gcTriggers++;
            global.gc();
            if (this.options.enableLogging) {
                logger.debug('Garbage collection triggered');
            }
        } else if (this.options.enableLogging) {
            logger.debug('Garbage collection not available (run with --expose-gc)');
        }
    }

    /**
     * Wait for garbage collection to complete
     * @returns {Promise} - Promise that resolves after GC
     */
    async waitForGC() {
        return new Promise(resolve => setTimeout(resolve, 100));
    }

    /**
     * Update memory usage history
     * @param {Object} usage - Current memory usage
     */
    updateMemoryHistory(usage) {
        this.memoryHistory.push(usage);

        // Keep only last 100 measurements
        if (this.memoryHistory.length > 100) {
            this.memoryHistory.shift();
        }

        // Update average memory usage
        const totalRSS = this.memoryHistory.reduce((sum, entry) => sum + entry.rss, 0);
        this.stats.avgMemoryUsage = totalRSS / this.memoryHistory.length;
    }

    /**
     * Detect potential memory leaks
     */
    detectMemoryLeaks() {
        if (this.memoryHistory.length < 20) return;

        // Check for consistent memory growth
        const recent = this.memoryHistory.slice(-10);
        const older = this.memoryHistory.slice(-20, -10);

        const recentAvg = recent.reduce((sum, entry) => sum + entry.rss, 0) / recent.length;
        const olderAvg = older.reduce((sum, entry) => sum + entry.rss, 0) / older.length;

        const growthRate = (recentAvg - olderAvg) / olderAvg;

        // If memory consistently growing by more than 10%
        if (growthRate > 0.1) {
            this.stats.memoryLeaksDetected++;
            logger.warn('Potential memory leak detected', {
                growthRate: `${(growthRate * 100).toFixed(2)}%`,
                recentAvg: `${(recentAvg / 1024 / 1024).toFixed(2)}MB`,
                olderAvg: `${(olderAvg / 1024 / 1024).toFixed(2)}MB`
            });

            // Trigger aggressive optimization
            setTimeout(() => this.optimizeMemory('aggressive'), 1000);
        }
    }

    /**
     * Add component to monitoring
     * @param {Object} component - Component to add
     */
    addComponent(component) {
        this.components.push(component);
        logger.debug(`Added component ${component.constructor?.name} to memory monitoring`);
    }

    /**
     * Remove component from monitoring
     * @param {Object} component - Component to remove
     */
    removeComponent(component) {
        const index = this.components.indexOf(component);
        if (index > -1) {
            this.components.splice(index, 1);
            logger.debug(`Removed component ${component.constructor?.name} from memory monitoring`);
        }
    }

    /**
     * Get memory optimization statistics
     * @returns {Object} - Statistics
     */
    getStats() {
        const currentUsage = process.memoryUsage();

        return {
            ...this.stats,
            currentMemory: {
                heapUsed: `${(currentUsage.heapUsed / 1024 / 1024).toFixed(2)}MB`,
                heapTotal: `${(currentUsage.heapTotal / 1024 / 1024).toFixed(2)}MB`,
                rss: `${(currentUsage.rss / 1024 / 1024).toFixed(2)}MB`,
                external: `${(currentUsage.external / 1024 / 1024).toFixed(2)}MB`,
                heapUsage: `${((currentUsage.heapUsed / currentUsage.heapTotal) * 100).toFixed(2)}%`
            },
            monitoring: this.monitoring,
            componentsMonitored: this.components.length,
            peakMemoryMB: `${(this.stats.peakMemoryUsage / 1024 / 1024).toFixed(2)}MB`,
            avgMemoryMB: `${(this.stats.avgMemoryUsage / 1024 / 1024).toFixed(2)}MB`,
            memoryFreedMB: `${(this.stats.memoryFreed / 1024 / 1024).toFixed(2)}MB`,
            lastOptimization: this.stats.lastOptimization > 0 ?
                new Date(this.stats.lastOptimization).toISOString() : 'Never'
        };
    }

    /**
     * Force memory optimization
     * @param {string} level - Optimization level
     */
    async forceOptimization(level = 'standard') {
        logger.info(`Forcing ${level} memory optimization...`);
        await this.optimizeMemory(level);
    }

    /**
     * Graceful shutdown
     */
    async shutdown() {
        logger.info('MemoryOptimizer shutting down...');

        this.stopMonitoring();

        // Final cleanup
        await this.optimizeMemory('aggressive');

        logger.info('MemoryOptimizer shutdown completed');
    }
}

module.exports = MemoryOptimizer;