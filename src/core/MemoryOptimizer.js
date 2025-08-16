// src/core/MemoryOptimizer.js - Automatic memory management
const logger = require('./Logger');
const constants = require('../config/constants');

class MemoryOptimizer {
    constructor(components = [], options = {}) {
        this.components = components;
        this.options = {
            checkInterval: options.checkInterval || constants.TIME.THIRTY_SECONDS,
            heapThreshold: options.heapThreshold || constants.MEMORY.HEAP_WARNING_THRESHOLD,
            rssThreshold: options.rssThreshold || constants.MEMORY.RSS_WARNING_THRESHOLD,
            forceGCThreshold: options.forceGCThreshold || constants.MEMORY.HEAP_CRITICAL_THRESHOLD,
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
            { chatHistory: constants.MEMORY.AGGRESSIVE_CHAT_HISTORY, expandableResponses: constants.MEMORY.AGGRESSIVE_EXPANDABLE_RESPONSES, insightsCache: constants.MEMORY.AGGRESSIVE_INSIGHTS_CACHE } :
            { chatHistory: constants.MEMORY.NORMAL_CHAT_HISTORY, expandableResponses: constants.MEMORY.NORMAL_EXPANDABLE_RESPONSES, insightsCache: constants.MEMORY.NORMAL_INSIGHTS_CACHE };

        Object.keys(component).forEach(key => {
            const value = component[key];

            if (value instanceof Map) {
                this.optimizeMap(value, key, maxSizes[key] || constants.MEMORY_OPTIMIZATION.DEFAULT_MAP_SIZE);
            } else if (value instanceof Set) {
                this.optimizeSet(value, key, maxSizes[key] || constants.MEMORY_OPTIMIZATION.DEFAULT_SET_SIZE);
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

            if (Array.isArray(value) && value.length > constants.MEMORY.MAX_MESSAGES_PER_CHANNEL) {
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
            const maxChannels = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_CHANNELS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_CHANNELS_NORMAL;
            const maxMessagesPerChannel = level === 'aggressive' ? constants.MEMORY.AGGRESSIVE_CHAT_HISTORY : constants.MEMORY.NORMAL_CHAT_HISTORY;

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
            const maxAge = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.CONTEXT_ANALYSIS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.CONTEXT_ANALYSIS_NORMAL;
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
            const maxAge = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.EXPANDABLE_RESPONSES_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.EXPANDABLE_RESPONSES_NORMAL;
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
            const maxAge = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.CONVERSATION_THREADS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.CONVERSATION_THREADS_NORMAL;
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
            const maxAge = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.PENDING_QUERIES_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.PENDING_QUERIES_NORMAL;
            const now = Date.now();

            component.pendingQueries = component.pendingQueries.filter(query =>
                now - (query.timestamp || 0) < maxAge
            );
        }
    }

    async cleanupInsightsGenerator(component, level) {
        // Clean insights cache
        if (component.insightsCache instanceof Map) {
            const maxAge = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.INSIGHTS_CACHE_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.INSIGHTS_CACHE_NORMAL;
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
        return new Promise(resolve => setTimeout(resolve, constants.MEMORY_OPTIMIZATION.OPTIMIZATION_DELAY));
    }

    /**
     * Update memory usage history
     * @param {Object} usage - Current memory usage
     */
    updateMemoryHistory(usage) {
        this.memoryHistory.push(usage);

        // Keep only last 100 measurements
        if (this.memoryHistory.length > constants.MEMORY_OPTIMIZATION.MAX_MEMORY_HISTORY) {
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
            setTimeout(() => this.optimizeMemory('aggressive'), constants.TIME.ONE_SECOND);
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

    // Add these missing methods to your MemoryOptimizer.js class
// Insert these methods into the MemoryOptimizer class after the optimizeArrayStructures method

    /**
     * Optimize ChatHistoryManager data structures
     * @param {Object} component - ChatHistoryManager component
     * @param {string} level - Optimization level
     */
    optimizeChatHistory(component, level) {
        const maxChannels = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_CHANNELS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_CHANNELS_NORMAL;
        const maxMessagesPerChannel = level === 'aggressive' ? constants.MEMORY.AGGRESSIVE_CHAT_HISTORY : constants.MEMORY.NORMAL_CHAT_HISTORY;
        const maxAnalysisAge = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.INSIGHTS_CACHE_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.INSIGHTS_CACHE_NORMAL;

        try {
            // Optimize main chat history storage
            if (component.chatHistory instanceof Map) {
                // Remove least active channels if over limit
                if (component.chatHistory.size > maxChannels) {
                    const channelActivity = Array.from(component.chatHistory.entries())
                        .map(([channelId, messages]) => ({
                            channelId,
                            activity: Array.isArray(messages) ? messages.length : 0,
                            lastMessage: Array.isArray(messages) && messages.length > 0 ?
                                Math.max(...messages.map(m => m.timestamp || 0)) : 0
                        }))
                        .sort((a, b) => (b.activity + b.lastMessage) - (a.activity + a.lastMessage));

                    const toRemove = channelActivity.slice(maxChannels);
                    toRemove.forEach(({ channelId }) => {
                        component.chatHistory.delete(channelId);
                    });

                    if (this.options.enableLogging) {
                        logger.debug(`ChatHistory: Removed ${toRemove.length} inactive channels`);
                    }
                }

                // Trim message history per channel
                let totalMessagesTrimmed = 0;
                for (const [channelId, messages] of component.chatHistory.entries()) {
                    if (Array.isArray(messages) && messages.length > maxMessagesPerChannel) {
                        const before = messages.length;
                        // Keep most recent messages
                        messages.splice(0, messages.length - maxMessagesPerChannel);
                        totalMessagesTrimmed += before - messages.length;
                    }
                }

                if (totalMessagesTrimmed > 0 && this.options.enableLogging) {
                    logger.debug(`ChatHistory: Trimmed ${totalMessagesTrimmed} old messages`);
                }
            }

            // Optimize context analysis cache
            if (component.contextAnalysis instanceof Map) {
                const now = Date.now();
                let removedAnalyses = 0;

                for (const [channelId, analysis] of component.contextAnalysis.entries()) {
                    if (!analysis || now - (analysis.timestamp || 0) > maxAnalysisAge) {
                        component.contextAnalysis.delete(channelId);
                        removedAnalyses++;
                    }
                }

                if (removedAnalyses > 0 && this.options.enableLogging) {
                    logger.debug(`ChatHistory: Removed ${removedAnalyses} stale analyses`);
                }
            }

            // Optimize message index if it exists
            if (component.messageIndex instanceof Map) {
                const maxIndexEntries = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_INDEX_ENTRIES_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_INDEX_ENTRIES_NORMAL;
                this.optimizeMap(component.messageIndex, 'messageIndex', maxIndexEntries);
            }

            // Optimize user activity tracking
            if (component.userActivity instanceof Map) {
                const maxUserEntries = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_USER_ENTRIES_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_USER_ENTRIES_NORMAL;
                this.optimizeMap(component.userActivity, 'userActivity', maxUserEntries);
            }

        } catch (error) {
            if (this.options.enableLogging) {
                logger.warn('ChatHistory optimization failed:', error.message);
            }
        }
    }

    /**
     * Optimize AIProcessor data structures
     * @param {Object} component - AIProcessor component
     * @param {string} level - Optimization level
     */
    optimizeAIProcessor(component, level) {
        const maxExpandableResponses = level === 'aggressive' ? constants.MEMORY.AGGRESSIVE_EXPANDABLE_RESPONSES : constants.MEMORY.NORMAL_EXPANDABLE_RESPONSES;
        const maxChannelExpandables = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_CHANNEL_EXPANDABLES_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_CHANNEL_EXPANDABLES_NORMAL;
        const maxCacheEntries = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_CACHE_ENTRIES_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_CACHE_ENTRIES_NORMAL;
        const maxResponseAge = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.INSIGHTS_CACHE_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.INSIGHTS_CACHE_NORMAL;

        try {
            // Optimize expandable responses storage
            if (component.expandableResponses instanceof Map) {
                const now = Date.now();
                let removedResponses = 0;

                // Remove by age first
                for (const [messageId, data] of component.expandableResponses.entries()) {
                    if (!data || now - (data.timestamp || 0) > maxResponseAge) {
                        component.expandableResponses.delete(messageId);
                        removedResponses++;
                    }
                }

                // Remove by size if still too large
                if (component.expandableResponses.size > maxExpandableResponses) {
                    const entries = Array.from(component.expandableResponses.entries())
                        .sort((a, b) => (a[1]?.timestamp || 0) - (b[1]?.timestamp || 0)); // Oldest first

                    const toRemove = entries.slice(0, component.expandableResponses.size - maxExpandableResponses);
                    toRemove.forEach(([messageId]) => {
                        component.expandableResponses.delete(messageId);
                        removedResponses++;
                    });
                }

                if (removedResponses > 0 && this.options.enableLogging) {
                    logger.debug(`AIProcessor: Removed ${removedResponses} old expandable responses`);
                }
            }

            // Optimize channel expandables tracking
            if (component.channelExpandables instanceof Map) {
                let optimizedChannels = 0;

                for (const [channelId, messageIds] of component.channelExpandables.entries()) {
                    if (Array.isArray(messageIds)) {
                        const before = messageIds.length;

                        // Remove invalid message IDs (not in expandableResponses)
                        const validIds = messageIds.filter(id =>
                            component.expandableResponses?.has(id)
                        );

                        // Keep only recent entries
                        const recentIds = validIds.slice(-10);

                        if (recentIds.length !== before) {
                            component.channelExpandables.set(channelId, recentIds);
                            optimizedChannels++;
                        }
                    }
                }

                // Remove channels with no expandables
                if (component.channelExpandables.size > maxChannelExpandables) {
                    const channelsByActivity = Array.from(component.channelExpandables.entries())
                        .sort((a, b) => (b[1]?.length || 0) - (a[1]?.length || 0));

                    const toRemove = channelsByActivity.slice(maxChannelExpandables);
                    toRemove.forEach(([channelId]) => {
                        component.channelExpandables.delete(channelId);
                    });

                    optimizedChannels += toRemove.length;
                }

                if (optimizedChannels > 0 && this.options.enableLogging) {
                    logger.debug(`AIProcessor: Optimized ${optimizedChannels} channel expandables`);
                }
            }

            // Optimize cache manager if present
            if (component.cacheManager && component.cacheManager.cache instanceof Map) {
                this.optimizeMap(component.cacheManager.cache, 'aiCache', maxCacheEntries);
            }

            // Optimize prompt templates cache if present
            if (component.promptTemplates && component.promptTemplates.cache instanceof Map) {
                const maxPromptCache = level === 'aggressive' ? 20 : 50;
                this.optimizeMap(component.promptTemplates.cache, 'promptTemplatesCache', maxPromptCache);
            }

            // Optimize tool orchestrator state if present
            if (component.toolOrchestrator) {
                this.optimizeToolOrchestrator(component.toolOrchestrator, level);
            }

        } catch (error) {
            if (this.options.enableLogging) {
                logger.warn('AIProcessor optimization failed:', error.message);
            }
        }
    }

    /**
     * Optimize ContextManager data structures
     * @param {Object} component - ContextManager component
     * @param {string} level - Optimization level
     */
    optimizeContextManager(component, level) {
        const maxConversationThreads = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_CONVERSATION_THREADS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_CONVERSATION_THREADS_NORMAL;
        const maxTopicTransitions = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_TOPIC_TRANSITIONS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_TOPIC_TRANSITIONS_NORMAL;
        const maxContextCache = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_CONTEXT_CACHE_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_CONTEXT_CACHE_NORMAL;
        const maxThreadAge = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.CONVERSATION_THREADS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.CONVERSATION_THREADS_NORMAL;
        const maxPatternHistory = level === 'aggressive' ? constants.MEMORY.AGGRESSIVE_CHAT_HISTORY : constants.MEMORY.NORMAL_CHAT_HISTORY;

        try {
            // Optimize conversation threads
            if (component.conversationThreads instanceof Map) {
                const now = Date.now();
                let removedThreads = 0;

                // Remove old threads
                for (const [channelId, thread] of component.conversationThreads.entries()) {
                    if (!thread || now - (thread.lastActivity || thread.timestamp || 0) > maxThreadAge) {
                        component.conversationThreads.delete(channelId);
                        removedThreads++;
                    }
                }

                // Remove by size if still too large
                if (component.conversationThreads.size > maxConversationThreads) {
                    const threadsByActivity = Array.from(component.conversationThreads.entries())
                        .sort((a, b) => (b[1]?.lastActivity || 0) - (a[1]?.lastActivity || 0));

                    const toRemove = threadsByActivity.slice(maxConversationThreads);
                    toRemove.forEach(([channelId]) => {
                        component.conversationThreads.delete(channelId);
                        removedThreads++;
                    });
                }

                if (removedThreads > 0 && this.options.enableLogging) {
                    logger.debug(`ContextManager: Removed ${removedThreads} old conversation threads`);
                }
            }

            // Optimize topic transitions
            if (component.topicTransitions instanceof Map) {
                this.optimizeMap(component.topicTransitions, 'topicTransitions', maxTopicTransitions);
            }

            // Optimize enhanced context cache
            if (component.enhancedContextCache instanceof Map) {
                this.optimizeMap(component.enhancedContextCache, 'enhancedContextCache', maxContextCache);
            }

            // Optimize pattern recognition data
            if (component.conversationalPatterns instanceof Map) {
                const maxPatterns = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_PATTERNS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_PATTERNS_NORMAL;
                this.optimizeMap(component.conversationalPatterns, 'conversationalPatterns', maxPatterns);
            }

            // Optimize user behavior tracking
            if (component.userBehaviorPatterns instanceof Map) {
                const maxUserPatterns = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_USER_PATTERNS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_USER_PATTERNS_NORMAL;
                this.optimizeMap(component.userBehaviorPatterns, 'userBehaviorPatterns', maxUserPatterns);
            }

            // Optimize temporal context data
            if (component.temporalContext instanceof Map) {
                const maxTemporalEntries = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_TEMPORAL_ENTRIES_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_TEMPORAL_ENTRIES_NORMAL;
                this.optimizeMap(component.temporalContext, 'temporalContext', maxTemporalEntries);
            }

            // Optimize pattern history arrays
            if (Array.isArray(component.patternHistory) && component.patternHistory.length > maxPatternHistory) {
                const before = component.patternHistory.length;
                component.patternHistory = component.patternHistory.slice(-maxPatternHistory);

                if (this.options.enableLogging) {
                    logger.debug(`ContextManager: Trimmed pattern history from ${before} to ${component.patternHistory.length}`);
                }
            }

            // Optimize relationship matrices if present
            if (component.topicRelationships instanceof Map) {
                const maxRelationships = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_RELATIONSHIPS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_RELATIONSHIPS_NORMAL;
                this.optimizeMap(component.topicRelationships, 'topicRelationships', maxRelationships);
            }

        } catch (error) {
            if (this.options.enableLogging) {
                logger.warn('ContextManager optimization failed:', error.message);
            }
        }
    }

    /**
     * Optimize ToolOrchestrator data structures
     * @param {Object} toolOrchestrator - ToolOrchestrator component
     * @param {string} level - Optimization level
     */
    optimizeToolOrchestrator(toolOrchestrator, level) {
        const maxWorkflowHistory = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_WORKFLOW_HISTORY_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_WORKFLOW_HISTORY_NORMAL;
        const maxToolResults = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_TOOL_RESULTS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_TOOL_RESULTS_NORMAL;

        try {
            // Optimize workflow execution history
            if (toolOrchestrator.workflowHistory instanceof Map) {
                this.optimizeMap(toolOrchestrator.workflowHistory, 'workflowHistory', maxWorkflowHistory);
            }

            // Optimize tool execution results cache
            if (toolOrchestrator.toolResults instanceof Map) {
                this.optimizeMap(toolOrchestrator.toolResults, 'toolResults', maxToolResults);
            }

            // Optimize performance metrics
            if (Array.isArray(toolOrchestrator.performanceMetrics)) {
                const maxMetrics = level === 'aggressive' ? constants.MEMORY_OPTIMIZATION.MAX_PATTERNS_AGGRESSIVE : constants.MEMORY_OPTIMIZATION.MAX_METRICS;
                if (toolOrchestrator.performanceMetrics.length > maxMetrics) {
                    const before = toolOrchestrator.performanceMetrics.length;
                    toolOrchestrator.performanceMetrics = toolOrchestrator.performanceMetrics.slice(-maxMetrics);

                    if (this.options.enableLogging) {
                        logger.debug(`ToolOrchestrator: Trimmed performance metrics from ${before} to ${maxMetrics}`);
                    }
                }
            }

        } catch (error) {
            if (this.options.enableLogging) {
                logger.warn('ToolOrchestrator optimization failed:', error.message);
            }
        }
    }
}

module.exports = MemoryOptimizer;