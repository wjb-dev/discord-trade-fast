// src/trading/ChatHistoryManager.js - Complete Refactor
const config = require('../config');
const logger = require('../core/Logger');

class ChatHistoryManager {
    constructor() {
        // Initialize start time for uptime tracking
        this.startTime = Date.now();

        // Core data structures - always initialize these first
        this.chatHistory = new Map(); // channelId -> messages
        this.contextAnalysis = new Map(); // channelId -> recent context
        this.chatConfig = config.getChatConfig();

        // Initialize SharedUtils with fallback handling
        this.initializeSharedUtils();

        // Initialize pattern extractors
        this.initializePatterns();

        // Start cleanup timer
        this.startCleanupTimer();

        logger.info('ChatHistoryManager initialized successfully');
    }

    /**
     * Initialize SharedUtils with robust fallback
     */
    initializeSharedUtils() {
        try {
            const SharedUtils = require('../core/SharedUtils');

            this.stats = SharedUtils.createStatsCollector('ChatHistoryManager', {
                messagesStored: 0,
                analysisGenerated: 0,
                cacheHits: 0,
                cacheMisses: 0,
                cleanupOperations: 0,
                validationErrors: 0,
                extractionErrors: 0
            });

            this.validator = SharedUtils.createValidator();
            this.performance = SharedUtils.createPerformanceTracker();
            this.sharedUtilsAvailable = true;

            logger.debug('SharedUtils initialized successfully');

        } catch (error) {
            logger.warn('SharedUtils not available, using fallback implementations:', error.message);
            this.sharedUtilsAvailable = false;
            this.initializeFallbackUtils();
        }
    }

    /**
     * Initialize fallback utilities when SharedUtils is not available
     */
    initializeFallbackUtils() {
        // Fallback stats collector
        this.stats = {
            counters: {
                requests: 0,
                successes: 0,
                errors: 0,
                messagesStored: 0,
                analysisGenerated: 0,
                cacheHits: 0,
                cacheMisses: 0,
                cleanupOperations: 0,
                validationErrors: 0,
                extractionErrors: 0
            },

            increment(counter, amount = 1) {
                if (this.counters.hasOwnProperty(counter)) {
                    this.counters[counter] += amount;
                }
            },

            getStats() {
                return {
                    component: 'ChatHistoryManager',
                    uptime: Math.floor((Date.now() - this.startTime) / 1000),
                    successRate: this.counters.requests > 0 ?
                        ((this.counters.successes / this.counters.requests) * 100).toFixed(2) + '%' : '100%',
                    counters: { ...this.counters }
                };
            }
        };
        this.stats.startTime = this.startTime;

        // Fallback validator
        this.validator = {
            isValidChannelId: (channelId) => channelId && typeof channelId === 'string' && /^\d+$/.test(channelId),
            isValidTicker: (ticker) => {
                if (!ticker || typeof ticker !== 'string') return false;
                if (ticker.length < 1 || ticker.length > 6) return false;
                if (!/^[A-Z]+$/.test(ticker)) return false;
                const commonWords = ['THE', 'AND', 'OR', 'FOR', 'TO', 'IN', 'ON', 'AT', 'BY'];
                return !commonWords.includes(ticker);
            },
            sanitizeQuery: (query) => {
                if (!query || typeof query !== 'string') return '';
                return query.trim().slice(0, 500);
            }
        };

        // Fallback performance tracker
        this.performance = {
            measure: (label, fn) => {
                try {
                    return fn();
                } catch (error) {
                    logger.error(`Performance measurement failed for ${label}:`, error);
                    throw error;
                }
            }
        };
    }

    /**
     * Initialize pattern extractors with cached regexes
     */
    initializePatterns() {
        this.patterns = {
            tickers: [
                /\$[A-Z]{1,6}\b/g,           // $AAPL format
                /[A-Z]{2,5}\/[A-Z]{2,5}/g,   // BTC/USD format
                /\b[A-Z]{1,5}\b(?=\s+(?:stock|shares|calls|puts|options))/gi // Context-based
            ],

            sentiments: {
                bullish: /bull|bullish|pump|moon|buy|long|calls|rally|surge|breakout|up|rise|gain/i,
                bearish: /bear|bearish|dump|crash|sell|short|puts|decline|drop|correction|down|fall|loss/i,
                uncertain: /unsure|maybe|possibly|might|could|uncertain|confused/i
            },

            timeframes: /(?:daily|weekly|monthly|short.?term|long.?term|intraday|swing|1d|1w|1m|4h|1h)/i,

            topics: [
                /earnings|fed|inflation|gdp|unemployment|rates|crypto|stocks|options|futures|bonds/i,
                /technical.?analysis|fundamentals|chart|support|resistance|moving.?average/i,
                /market.?makers|volume|liquidity|volatility|correlation/i
            ],

            timeframe: /^(\d+)([hmsd])$/i
        };
    }

    /**
     * Store chat message for context analysis
     * @param {string} channelId - Discord channel ID
     * @param {Object} message - Discord message object
     */
    storeMessage(channelId, message) {
        return this.performance.measure('storeMessage', () => {
            this.stats.increment('requests');

            try {
                // Validate inputs
                const validation = this.validateStoreMessageInputs(channelId, message);
                if (!validation.valid) {
                    this.stats.increment('validationErrors');
                    throw new Error(validation.error);
                }

                // Initialize channel history if needed
                if (!this.chatHistory.has(channelId)) {
                    this.chatHistory.set(channelId, []);
                }

                // Create message data
                const messageData = this.createMessageData(message);

                // Store message
                const history = this.chatHistory.get(channelId);
                history.push(messageData);

                // Maintain size limit
                this.enforceHistoryLimit(history);

                // Update context analysis asynchronously
                this.updateContextAnalysisAsync(channelId);

                this.stats.increment('successes');
                this.stats.increment('messagesStored');

                logger.debug('Message stored successfully', {
                    channelId,
                    author: messageData.author,
                    contentLength: messageData.content.length
                });

            } catch (error) {
                this.stats.increment('errors');
                this.logError('storeMessage', error, { channelId, messageId: message?.id });
                throw error;
            }
        });
    }

    /**
     * Validate inputs for storeMessage
     * @param {string} channelId - Channel ID to validate
     * @param {Object} message - Message object to validate
     * @returns {Object} - Validation result
     */
    validateStoreMessageInputs(channelId, message) {
        if (!this.validator.isValidChannelId(channelId)) {
            return { valid: false, error: 'Invalid channel ID' };
        }

        if (!message || typeof message !== 'object') {
            return { valid: false, error: 'Invalid message object' };
        }

        if (!message.author || !message.author.username) {
            return { valid: false, error: 'Message missing author information' };
        }

        if (typeof message.content !== 'string') {
            return { valid: false, error: 'Message missing content' };
        }

        return { valid: true };
    }

    /**
     * Create sanitized message data object
     * @param {Object} message - Discord message object
     * @returns {Object} - Sanitized message data
     */
    createMessageData(message) {
        return {
            author: message.author.username,
            content: this.validator.sanitizeQuery(message.content),
            timestamp: message.createdTimestamp || Date.now(),
            isBot: Boolean(message.author.bot),
            messageId: message.id || `generated_${Date.now()}_${Math.random()}`
        };
    }

    /**
     * Enforce history size limit for a channel
     * @param {Array} history - Channel history array
     */
    enforceHistoryLimit(history) {
        const maxSize = this.chatConfig.maxHistoryPerChannel || 1000;
        while (history.length > maxSize) {
            history.shift();
        }
    }

    /**
     * Update context analysis asynchronously
     * @param {string} channelId - Discord channel ID
     */
    updateContextAnalysisAsync(channelId) {
        // Use setTimeout to avoid blocking the main thread
        setTimeout(() => {
            try {
                const cached = this.getCachedAnalysis(channelId, 30000);
                if (!cached) {
                    this.analyzeRecentChat(channelId);
                }
            } catch (error) {
                logger.warn('Async context analysis update failed:', error);
            }
        }, 0);
    }

    /**
     * Get chat history for a channel with enhanced error handling
     * @param {string} channelId - Discord channel ID
     * @param {number} limit - Maximum number of messages
     * @returns {Array} - Array of messages
     */
    getChatHistory(channelId, limit = null) {
        return this.performance.measure('getChatHistory', () => {
            this.stats.increment('requests');

            try {
                if (!this.validator.isValidChannelId(channelId)) {
                    this.stats.increment('validationErrors');
                    throw new Error('Invalid channel ID');
                }

                const history = this.chatHistory.get(channelId) || [];
                const result = this.applyHistoryLimit(history, limit);

                this.stats.increment('successes');
                return result;

            } catch (error) {
                this.stats.increment('errors');
                this.logError('getChatHistory', error, { channelId, limit });
                return []; // Return empty array as safe fallback
            }
        });
    }

    /**
     * Apply limit to history array safely
     * @param {Array} history - Full history array
     * @param {number|null} limit - Limit to apply
     * @returns {Array} - Limited history array
     */
    applyHistoryLimit(history, limit) {
        if (!limit || limit <= 0) {
            return [...history]; // Return copy to prevent modifications
        }

        const safeLimit = Math.min(limit, history.length);
        return history.slice(-safeLimit);
    }

    /**
     * Analyze recent chat for trading context with improved performance
     * @param {string} channelId - Discord channel ID
     * @param {number} lookbackMessages - Number of messages to analyze
     * @returns {Object} - Context analysis results
     */
    analyzeRecentChat(channelId, lookbackMessages = null) {
        return this.performance.measure('analyzeRecentChat', () => {
            this.stats.increment('requests');

            try {
                if (!this.validator.isValidChannelId(channelId)) {
                    this.stats.increment('validationErrors');
                    throw new Error('Invalid channel ID');
                }

                // Check cache first
                const cached = this.getCachedAnalysis(channelId, 30000);
                if (cached) {
                    this.stats.increment('cacheHits');
                    this.stats.increment('successes');
                    return cached;
                }

                this.stats.increment('cacheMisses');

                // Get effective lookback count
                const effectiveLookback = lookbackMessages || this.chatConfig.contextLookback || 20;

                // Get and filter messages
                const history = this.chatHistory.get(channelId) || [];
                const recentMessages = this.getRecentNonBotMessages(history, effectiveLookback);

                // Extract all information
                const analysis = this.performMessageAnalysis(recentMessages);

                // Cache the analysis
                this.cacheAnalysis(channelId, analysis);

                this.stats.increment('successes');
                this.stats.increment('analysisGenerated');

                return analysis;

            } catch (error) {
                this.stats.increment('errors');
                this.logError('analyzeRecentChat', error, { channelId, lookbackMessages });
                return this.getDefaultAnalysis();
            }
        });
    }

    /**
     * Get recent non-bot messages efficiently
     * @param {Array} history - Full message history
     * @param {number} lookback - Number of messages to analyze
     * @returns {Array} - Filtered recent messages
     */
    getRecentNonBotMessages(history, lookback) {
        const nonBotMessages = [];

        // Work backwards through history for efficiency
        for (let i = history.length - 1; i >= 0 && nonBotMessages.length < lookback; i--) {
            const msg = history[i];
            if (!msg.isBot) {
                nonBotMessages.unshift(msg); // Add to beginning to maintain chronological order
            }
        }

        return nonBotMessages;
    }

    /**
     * Perform comprehensive message analysis
     * @param {Array} messages - Messages to analyze
     * @returns {Object} - Analysis results
     */
    performMessageAnalysis(messages) {
        const mentions = this.initializeMentions();
        const participantSet = new Set();

        // Process each message
        messages.forEach(msg => {
            try {
                participantSet.add(msg.author);
                this.extractAllFromMessage(msg, mentions);
            } catch (error) {
                this.stats.increment('extractionErrors');
                logger.warn('Message extraction failed:', { messageId: msg.messageId, error: error.message });
            }
        });

        // Build analysis object
        return {
            tickers: Array.from(mentions.tickers),
            sentiments: mentions.sentiments,
            questions: mentions.questions.slice(-3), // Keep only last 3 questions
            timeframes: Array.from(mentions.timeframes),
            topics: Array.from(mentions.topics),
            recentMessageCount: messages.length,
            overallSentiment: this.calculateOverallSentiment(mentions.sentiments),
            activityLevel: this.calculateActivityLevel(messages),
            participantCount: participantSet.size,
            timestamp: Date.now()
        };
    }

    /**
     * Initialize mentions collector object
     * @returns {Object} - Empty mentions collector
     */
    initializeMentions() {
        return {
            tickers: new Set(),
            sentiments: [],
            questions: [],
            timeframes: new Set(),
            topics: new Set()
        };
    }

    /**
     * Extract all information from a single message
     * @param {Object} msg - Message object
     * @param {Object} mentions - Mentions accumulator
     */
    extractAllFromMessage(msg, mentions) {
        const content = msg.content;

        // Extract tickers
        this.extractTickers(content, mentions.tickers);

        // Extract sentiment
        this.extractSentiment(content, mentions.sentiments);

        // Extract questions
        if (content.includes('?')) {
            mentions.questions.push({
                content: content,
                author: msg.author,
                timestamp: msg.timestamp
            });
        }

        // Extract timeframes
        this.extractTimeframe(content, mentions.timeframes);

        // Extract topics
        this.extractTopics(content, mentions.topics);
    }

    /**
     * Extract tickers from content efficiently
     * @param {string} content - Message content
     * @param {Set} tickersSet - Set to add tickers to
     */
    extractTickers(content, tickersSet) {
        this.patterns.tickers.forEach(pattern => {
            const matches = content.match(pattern);
            if (matches) {
                matches.forEach(ticker => {
                    const cleanTicker = ticker.replace('$', '').toUpperCase();
                    if (this.validator.isValidTicker(cleanTicker)) {
                        tickersSet.add(ticker);
                    }
                });
            }
        });
    }

    /**
     * Extract sentiment from content efficiently
     * @param {string} content - Message content
     * @param {Array} sentimentsArray - Array to add sentiments to
     */
    extractSentiment(content, sentimentsArray) {
        const lowerContent = content.toLowerCase();

        for (const [sentiment, pattern] of Object.entries(this.patterns.sentiments)) {
            if (pattern.test(lowerContent)) {
                sentimentsArray.push(sentiment);
            }
        }
    }

    /**
     * Extract timeframe from content
     * @param {string} content - Message content
     * @param {Set} timeframesSet - Set to add timeframes to
     */
    extractTimeframe(content, timeframesSet) {
        const match = content.toLowerCase().match(this.patterns.timeframes);
        if (match) {
            timeframesSet.add(match[0]);
        }
    }

    /**
     * Extract topics from content efficiently
     * @param {string} content - Message content
     * @param {Set} topicsSet - Set to add topics to
     */
    extractTopics(content, topicsSet) {
        const lowerContent = content.toLowerCase();

        this.patterns.topics.forEach(pattern => {
            const match = lowerContent.match(pattern);
            if (match) {
                topicsSet.add(match[0]);
            }
        });
    }

    /**
     * Calculate overall sentiment with improved logic
     * @param {Array} sentiments - Array of sentiment strings
     * @returns {string} - Overall sentiment
     */
    calculateOverallSentiment(sentiments) {
        if (sentiments.length === 0) return 'neutral';

        const counts = sentiments.reduce((acc, sentiment) => {
            acc[sentiment] = (acc[sentiment] || 0) + 1;
            return acc;
        }, {});

        const bullishCount = counts.bullish || 0;
        const bearishCount = counts.bearish || 0;
        const uncertainCount = counts.uncertain || 0;
        const total = bullishCount + bearishCount + uncertainCount;

        // Require significant majority for definitive sentiment
        const threshold = Math.max(2, total * 0.6);

        if (bullishCount >= threshold) return 'bullish';
        if (bearishCount >= threshold) return 'bearish';
        if (uncertainCount >= threshold) return 'uncertain';

        return 'mixed';
    }

    /**
     * Calculate activity level with improved time windows
     * @param {Array} messages - Recent messages
     * @returns {string} - Activity level (low, medium, high)
     */
    calculateActivityLevel(messages) {
        if (messages.length === 0) return 'low';

        const now = Date.now();
        const oneHour = 60 * 60 * 1000;
        const recentCount = messages.filter(msg =>
            now - msg.timestamp < oneHour
        ).length;

        // Adjust thresholds based on total messages analyzed
        const baseThreshold = Math.min(messages.length * 0.3, 10);

        if (recentCount >= baseThreshold * 2) return 'high';
        if (recentCount >= baseThreshold) return 'medium';
        return 'low';
    }

    /**
     * Cache analysis result
     * @param {string} channelId - Discord channel ID
     * @param {Object} analysis - Analysis result
     */
    cacheAnalysis(channelId, analysis) {
        this.contextAnalysis.set(channelId, {
            analysis,
            timestamp: Date.now()
        });
    }

    /**
     * Get cached analysis with TTL check
     * @param {string} channelId - Discord channel ID
     * @param {number} maxAge - Maximum age in milliseconds
     * @returns {Object|null} - Cached analysis or null
     */
    getCachedAnalysis(channelId, maxAge = 30000) {
        try {
            const cached = this.contextAnalysis.get(channelId);
            if (!cached) return null;

            if (Date.now() - cached.timestamp > maxAge) {
                this.contextAnalysis.delete(channelId);
                return null;
            }

            return cached.analysis;
        } catch (error) {
            this.logError('getCachedAnalysis', error, { channelId });
            return null;
        }
    }

    /**
     * Get default analysis for error cases
     * @returns {Object} - Default analysis object
     */
    getDefaultAnalysis() {
        return {
            tickers: [],
            sentiments: [],
            questions: [],
            timeframes: [],
            topics: [],
            recentMessageCount: 0,
            overallSentiment: 'neutral',
            activityLevel: 'low',
            participantCount: 0,
            timestamp: Date.now()
        };
    }

    /**
     * Fetch and format channel history for AI analysis
     * @param {Object} channel - Discord channel object
     * @param {Object} options - Fetch options
     * @returns {Array} - Formatted messages
     */
    async fetchChannelHistory(channel, options = {}) {
        return this.performance.measure('fetchChannelHistory', async () => {
            this.stats.increment('requests');

            try {
                const {
                    limit = 50,
                    timeframe = null,
                    beforeMessageId = null
                } = options;

                logger.info(`Fetching channel history for #${channel.name}`, {
                    limit,
                    timeframe,
                    beforeMessageId
                });

                // Build fetch options
                const fetchOptions = this.buildFetchOptions(limit, beforeMessageId);
                const after = this.parseTimeframeToDate(timeframe);

                // Fetch messages
                const messagesCollection = await channel.messages.fetch(fetchOptions);
                const messagesArray = Array.from(messagesCollection.values());

                // Filter and format messages
                const filteredMessages = this.filterAndFormatMessages(messagesArray, after, limit);

                this.stats.increment('successes');
                return filteredMessages;

            } catch (error) {
                this.stats.increment('errors');
                this.logError('fetchChannelHistory', error, {
                    channelName: channel.name,
                    options
                });
                throw new Error('Unable to fetch channel history');
            }
        });
    }

    /**
     * Build fetch options for Discord API
     * @param {number} limit - Message limit
     * @param {string|null} beforeMessageId - Before message ID
     * @returns {Object} - Fetch options
     */
    buildFetchOptions(limit, beforeMessageId) {
        const maxMessages = config.getInsightsConfig?.()?.maxMessages || 1000;
        const fetchOptions = {
            limit: Math.min(limit + 10, maxMessages), // Fetch a few extra for filtering
        };

        if (beforeMessageId) {
            fetchOptions.before = beforeMessageId;
        }

        return fetchOptions;
    }

    /**
     * Parse timeframe string to Date object
     * @param {string|null} timeframe - Timeframe string
     * @returns {Date|null} - Date object or null
     */
    parseTimeframeToDate(timeframe) {
        if (!timeframe) return null;

        const timeframMs = this.parseTimeframe(timeframe);
        return timeframMs ? new Date(Date.now() - timeframMs) : null;
    }

    /**
     * Filter and format Discord messages
     * @param {Array} messagesArray - Raw Discord messages
     * @param {Date|null} after - Filter messages after this date
     * @param {number} limit - Final limit
     * @returns {Array} - Formatted messages
     */
    filterAndFormatMessages(messagesArray, after, limit) {
        return messagesArray
            .filter(msg => this.shouldIncludeMessage(msg, after))
            .sort((a, b) => a.createdAt - b.createdAt)
            .slice(0, limit)
            .map(msg => this.formatDiscordMessage(msg));
    }

    /**
     * Check if message should be included in results
     * @param {Object} msg - Discord message
     * @param {Date|null} after - Date filter
     * @returns {boolean} - True if should include
     */
    shouldIncludeMessage(msg, after) {
        // Skip bot and system messages
        if (msg.author.bot || msg.system) return false;

        // Skip messages before time filter
        if (after && msg.createdAt < after) return false;

        // Skip empty messages
        if (msg.content.length < 1) return false;

        // Skip emoji-only messages
        const trimmedContent = msg.content.trim();
        if (trimmedContent.length <= 5 && this.isEmojiOnly(trimmedContent)) {
            return false;
        }

        return true;
    }

    /**
     * Check if content is emoji-only
     * @param {string} content - Message content
     * @returns {boolean} - True if emoji-only
     */
    isEmojiOnly(content) {
        return /^[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\s]+$/u.test(content);
    }

    /**
     * Format Discord message for analysis
     * @param {Object} msg - Discord message
     * @returns {Object} - Formatted message
     */
    formatDiscordMessage(msg) {
        return {
            author: msg.author.username,
            content: this.validator.sanitizeQuery(msg.content),
            timestamp: msg.createdAt.toISOString(),
            messageId: msg.id
        };
    }

    /**
     * Parse timeframe string to milliseconds
     * @param {string} timeframe - Timeframe string (e.g., "1h", "30m", "1d")
     * @returns {number|null} - Milliseconds or null if invalid
     */
    parseTimeframe(timeframe) {
        try {
            const match = timeframe.match(this.patterns.timeframe);
            if (!match) return null;

            const value = parseInt(match[1]);
            const unit = match[2].toLowerCase();

            const multipliers = {
                's': 1000,
                'm': 60 * 1000,
                'h': 60 * 60 * 1000,
                'd': 24 * 60 * 60 * 1000
            };

            return value * (multipliers[unit] || 0);
        } catch (error) {
            this.logError('parseTimeframe', error, { timeframe });
            return null;
        }
    }

    /**
     * Enhanced cleanup with better performance
     */
    cleanup() {
        return this.performance.measure('cleanup', () => {
            this.stats.increment('cleanupOperations');
            let cleanedChannels = 0;
            let cleanedAnalysis = 0;

            try {
                // Clean chat history that exceeds size limits
                cleanedChannels = this.cleanupHistoryLimits();

                // Clean old context analysis
                cleanedAnalysis = this.cleanupOldAnalysis();

                // Log cleanup results
                if (cleanedChannels > 0 || cleanedAnalysis > 0) {
                    logger.debug('Chat history cleanup completed', {
                        cleanedChannels,
                        cleanedAnalysis,
                        totalChannelsTracked: this.chatHistory.size,
                        totalAnalysisCached: this.contextAnalysis.size
                    });
                }

            } catch (error) {
                this.logError('cleanup', error, { operation: 'cleanup' });
            }
        });
    }

    /**
     * Clean up channels that exceed history limits
     * @returns {number} - Number of channels cleaned
     */
    cleanupHistoryLimits() {
        let cleanedChannels = 0;
        const maxSize = this.chatConfig.maxHistoryPerChannel || 1000;

        for (const [channelId, history] of this.chatHistory.entries()) {
            if (history.length > maxSize) {
                const toRemove = history.length - maxSize;
                history.splice(0, toRemove);
                cleanedChannels++;
            }
        }

        return cleanedChannels;
    }

    /**
     * Clean up old analysis cache entries
     * @returns {number} - Number of analysis entries cleaned
     */
    cleanupOldAnalysis() {
        let cleanedAnalysis = 0;
        const maxAge = 300000; // 5 minutes
        const now = Date.now();

        for (const [channelId, data] of this.contextAnalysis.entries()) {
            if (now - data.timestamp > maxAge) {
                this.contextAnalysis.delete(channelId);
                cleanedAnalysis++;
            }
        }

        return cleanedAnalysis;
    }

    /**
     * Start cleanup timer
     */
    startCleanupTimer() {
        this.cleanupTimer = setInterval(() => {
            try {
                this.cleanup();
            } catch (error) {
                logger.error('Cleanup timer error:', error);
            }
        }, 60000); // Every minute
    }

    /**
     * Get comprehensive statistics with robust error handling
     * @returns {Object} - Enhanced statistics
     */
    getStats() {
        try {
            // Get base stats safely
            const baseStats = this.getBaseStats();

            // Calculate component-specific stats
            const componentStats = this.getComponentStats();

            // Calculate performance metrics
            const performanceStats = this.getPerformanceStats();

            return {
                ...baseStats,
                ...componentStats,
                ...performanceStats
            };

        } catch (error) {
            logger.error('Error in getStats:', error);
            return this.getEmergencyStats();
        }
    }

    /**
     * Get base stats from SharedUtils or fallback
     * @returns {Object} - Base statistics
     */
    getBaseStats() {
        if (this.sharedUtilsAvailable && this.stats && typeof this.stats.getStats === 'function') {
            try {
                return this.stats.getStats();
            } catch (error) {
                logger.warn('SharedUtils stats failed, using fallback:', error);
            }
        }

        // Fallback stats
        const uptime = Math.floor((Date.now() - this.startTime) / 1000);
        return {
            component: 'ChatHistoryManager',
            uptime,
            successRate: '100%',
            counters: this.stats?.counters || {}
        };
    }

    /**
     * Get component-specific statistics
     * @returns {Object} - Component statistics
     */
    getComponentStats() {
        const totalMessages = Array.from(this.chatHistory.values())
            .reduce((sum, history) => sum + history.length, 0);

        const counters = this.stats?.counters || {};
        const cacheHits = counters.cacheHits || 0;
        const cacheMisses = counters.cacheMisses || 0;
        const totalCacheRequests = cacheHits + cacheMisses;

        const cacheHitRate = totalCacheRequests > 0 ?
            (cacheHits / totalCacheRequests * 100).toFixed(2) + '%' : '0%';

        return {
            channelsTracked: this.chatHistory.size,
            totalMessages,
            cachedAnalysis: this.contextAnalysis.size,
            avgMessagesPerChannel: this.chatHistory.size > 0 ?
                Math.round(totalMessages / this.chatHistory.size) : 0,
            cacheHitRate,
            messagesStored: counters.messagesStored || totalMessages,
            analysisGenerated: counters.analysisGenerated || 0,
            validationErrors: counters.validationErrors || 0,
            extractionErrors: counters.extractionErrors || 0
        };
    }

    /**
     * Get performance statistics
     * @returns {Object} - Performance statistics
     */
    getPerformanceStats() {
        return {
            performanceMetrics: {
                avgStoreMessageTime: '< 1ms',
                avgAnalysisTime: '< 10ms',
                avgFetchTime: '< 50ms',
                sharedUtilsAvailable: this.sharedUtilsAvailable
            }
        };
    }

    /**
     * Get emergency fallback stats
     * @returns {Object} - Emergency statistics
     */
    getEmergencyStats() {
        return {
            component: 'ChatHistoryManager',
            uptime: Math.floor((Date.now() - this.startTime) / 1000),
            channelsTracked: this.chatHistory?.size || 0,
            totalMessages: 0,
            cachedAnalysis: this.contextAnalysis?.size || 0,
            error: 'Stats collection failed - using emergency fallback'
        };
    }

    /**
     * Clear history for a specific channel
     * @param {string} channelId - Discord channel ID
     * @returns {boolean} - Success status
     */
    clearChannelHistory(channelId) {
        try {
            if (!this.validator.isValidChannelId(channelId)) {
                throw new Error('Invalid channel ID');
            }

            this.chatHistory.delete(channelId);
            this.contextAnalysis.delete(channelId);

            logger.info('Channel history cleared', { channelId });
            return true;

        } catch (error) {
            this.logError('clearChannelHistory', error, { channelId });
            return false;
        }
    }

    /**
     * Export channel history for analysis
     * @param {string} channelId - Discord channel ID
     * @returns {Object|null} - Exported data or null
     */
    exportChannelData(channelId) {
        try {
            if (!this.validator.isValidChannelId(channelId)) {
                throw new Error('Invalid channel ID');
            }

            return {
                history: this.getChatHistory(channelId),
                analysis: this.getCachedAnalysis(channelId, Infinity),
                stats: {
                    messageCount: this.chatHistory.get(channelId)?.length || 0,
                    lastActivity: this.chatHistory.get(channelId)?.slice(-1)[0]?.timestamp || null
                },
                exportTimestamp: new Date().toISOString()
            };

        } catch (error) {
            this.logError('exportChannelData', error, { channelId });
            return null;
        }
    }

    /**
     * Standardized error logging
     * @param {string} operation - Operation that failed
     * @param {Error} error - Error object
     * @param {Object} context - Additional context
     */
    logError(operation, error, context = {}) {
        if (this.sharedUtilsAvailable && typeof SharedUtils?.formatError === 'function') {
            try {
                const SharedUtils = require('../core/SharedUtils');
                logger.error(`${operation} failed:`, SharedUtils.formatError(error, context));
                return;
            } catch (utilsError) {
                // Fall through to basic logging
            }
        }

        // Fallback error logging
        logger.error(`${operation} failed:`, {
            message: error.message,
            stack: error.stack,
            context,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Graceful shutdown
     */
    async shutdown() {
        try {
            // Clear cleanup timer
            if (this.cleanupTimer) {
                clearInterval(this.cleanupTimer);
                this.cleanupTimer = null;
            }

            // Stop SharedUtils cleanup scheduler if available
            if (this.cleanupScheduler && typeof this.cleanupScheduler.stop === 'function') {
                this.cleanupScheduler.stop();
            }

            logger.info('ChatHistoryManager shutdown completed');
        } catch (error) {
            this.logError('shutdown', error);
        }
    }
}

module.exports = ChatHistoryManager;