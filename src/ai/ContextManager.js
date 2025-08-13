// src/ai/ContextManager.js
const logger = require('../core/Logger');
const SharedUtils = require('../core/SharedUtils');

class ContextManager {
    constructor(chatHistoryManager, contextAnalyzer) {
        this.chatHistoryManager = chatHistoryManager;
        this.contextAnalyzer = contextAnalyzer;

        this.stats = SharedUtils.createStatsCollector('ContextManager', {
            contextEnhanced: 0,
            patternMatches: 0,
            contextMisses: 0
        });

        this.performance = SharedUtils.createPerformanceTracker();

        // Context patterns for intelligent response enhancement
        this.contextPatterns = {
            followUp: /\b(also|and|additionally|furthermore|moreover)\b/i,
            reference: /\b(that|this|it|those|these)\b/i,
            continuation: /\b(but|however|although|though|yet)\b/i,
            expansion: /\b(expand|elaborate|more|details|deeper)\b/i,
            comparison: /\b(vs|versus|compared to|better than|worse than)\b/i,
            temporal: /\b(now|today|recently|lately|currently)\b/i
        };

        // Context memory for ongoing conversations
        this.conversationThreads = new Map(); // channelId -> thread context
        this.topicTransitions = new Map(); // channelId -> topic flow
    }

    /**
     * Build enhanced context for AI responses
     */
    async buildEnhancedContext(query, channelId, context = {}) {
        return this.performance.measure('buildEnhancedContext', async () => {
            this.stats.increment('requests');

            try {
                const enhancedContext = {
                    ...context,
                    conversational: {},
                    temporal: {},
                    relational: {},
                    predictive: {}
                };

                // 1. Conversational Context
                enhancedContext.conversational = await this.buildConversationalContext(query, channelId);

                // 2. Temporal Context
                enhancedContext.temporal = this.buildTemporalContext(channelId);

                // 3. Relational Context
                enhancedContext.relational = this.buildRelationalContext(query, channelId);

                // 4. Predictive Context
                enhancedContext.predictive = this.buildPredictiveContext(query, channelId);

                this.stats.increment('successes');
                this.stats.increment('contextEnhanced');

                return enhancedContext;

            } catch (error) {
                this.stats.increment('errors');
                logger.error('Failed to build enhanced context:', SharedUtils.formatError(error, {
                    query: query?.substring(0, 50),
                    channelId
                }));
                return context; // Return original context as fallback
            }
        });
    }

    /**
     * Build conversational context from recent chat
     */
    async buildConversationalContext(query, channelId) {
        const recentChat = this.chatHistoryManager.analyzeRecentChat(channelId, 10);
        const recentHistory = this.chatHistoryManager.getChatHistory(channelId, 5);

        return {
            ongoingTopics: recentChat.topics,
            activeTickers: recentChat.tickers,
            currentSentiment: recentChat.overallSentiment,
            recentQuestions: recentChat.questions.slice(-2),
            participantCount: recentChat.participantCount,
            activityLevel: recentChat.activityLevel,

            // Pattern analysis
            isFollowUp: this.detectPattern(query, 'followUp'),
            hasReferences: this.detectPattern(query, 'reference'),
            isContinuation: this.detectPattern(query, 'continuation'),
            needsExpansion: this.detectPattern(query, 'expansion'),
            hasComparison: this.detectPattern(query, 'comparison'),
            isTimeSensitive: this.detectPattern(query, 'temporal'),

            // Conversation thread
            threadId: this.getOrCreateThreadId(channelId),
            messagePosition: recentHistory.length,

            // Previous bot responses context
            lastBotResponse: this.getLastBotResponse(channelId),
            expandableAvailable: this.hasExpandableContent(channelId)
        };
    }

    /**
     * Build temporal context for time-aware responses
     */
    buildTemporalContext(channelId) {
        const now = new Date();
        const marketHours = this.getMarketHours();
        const recentActivity = this.getRecentActivityMetrics(channelId);

        return {
            currentTime: now.toISOString(),
            marketSession: this.getCurrentMarketSession(now),
            isMarketHours: this.isMarketOpen(now),
            timeZone: 'UTC',
            dayOfWeek: now.getDay(),

            // Activity patterns
            recentActivityLevel: recentActivity.level,
            peakActivityTime: recentActivity.peakTime,
            quietPeriods: recentActivity.quietPeriods,

            // Market timing
            nextMarketEvent: this.getNextMarketEvent(),
            timeToMarketOpen: marketHours.timeToOpen,
            timeToMarketClose: marketHours.timeToClose
        };
    }

    /**
     * Build relational context for connected information
     */
    buildRelationalContext(query, channelId) {
        const currentTopics = this.chatHistoryManager.analyzeRecentChat(channelId, 15);
        const historicalTopics = this.getHistoricalTopics(channelId);

        return {
            // Topic relationships
            relatedTickers: this.findRelatedTickers(currentTopics.tickers),
            topicClusters: this.clusterTopics(currentTopics.topics),
            sentimentCorrelations: this.findSentimentCorrelations(channelId),

            // Historical patterns
            recurringTopics: this.findRecurringTopics(historicalTopics),
            topicEvolution: this.analyzeTopicEvolution(channelId),
            userInterests: this.identifyUserInterests(channelId),

            // Cross-channel insights (if available)
            similarDiscussions: this.findSimilarDiscussions(query),
            trendingTopics: this.getTrendingTopics()
        };
    }

    /**
     * Build predictive context for proactive responses
     */
    buildPredictiveContext(query, channelId) {
        const patterns = this.analyzeQueryPatterns(query, channelId);
        const trends = this.analyzeTrends(channelId);

        return {
            // Query prediction
            likelyNextQuestions: this.predictNextQuestions(query, channelId),
            suggestedTopics: this.suggestRelatedTopics(query, channelId),
            anticipatedNeeds: this.anticipateUserNeeds(patterns),

            // Trend prediction
            emergingTopics: trends.emerging,
            decliningInterest: trends.declining,
            cyclicalPatterns: trends.cyclical,

            // Response optimization
            optimalResponseLength: this.determineOptimalLength(query, channelId),
            preferredResponseStyle: this.determineResponseStyle(channelId),
            toolsToPreload: this.predictNeededTools(query, patterns)
        };
    }

    /**
     * Detect conversation patterns in query
     */
    detectPattern(query, patternType) {
        this.stats.increment('patternMatches');
        const pattern = this.contextPatterns[patternType];
        return pattern ? pattern.test(query) : false;
    }

    /**
     * Get or create conversation thread ID
     */
    getOrCreateThreadId(channelId) {
        if (!this.conversationThreads.has(channelId)) {
            this.conversationThreads.set(channelId, {
                id: `thread_${channelId}_${Date.now()}`,
                startTime: Date.now(),
                messageCount: 0,
                topics: [],
                participants: new Set()
            });
        }

        const thread = this.conversationThreads.get(channelId);
        thread.messageCount++;
        return thread.id;
    }

    /**
     * Get market hours information
     */
    getMarketHours() {
        const now = new Date();
        const marketOpen = new Date();
        marketOpen.setHours(9, 30, 0, 0); // 9:30 AM EST

        const marketClose = new Date();
        marketClose.setHours(16, 0, 0, 0); // 4:00 PM EST

        return {
            timeToOpen: marketOpen.getTime() - now.getTime(),
            timeToClose: marketClose.getTime() - now.getTime(),
            isOpen: now >= marketOpen && now <= marketClose && now.getDay() >= 1 && now.getDay() <= 5
        };
    }

    /**
     * Generate context-aware prompt enhancement
     */
    generateContextualPromptEnhancement(basePrompt, enhancedContext) {
        let enhancement = '';

        const { conversational, temporal, relational, predictive } = enhancedContext;

        // Add conversational context
        if (conversational.ongoingTopics.length > 0) {
            enhancement += `\nCurrent conversation topics: ${conversational.ongoingTopics.join(', ')}`;
        }

        if (conversational.activeTickers.length > 0) {
            enhancement += `\nActive tickers being discussed: ${conversational.activeTickers.join(', ')}`;
        }

        if (conversational.currentSentiment !== 'neutral') {
            enhancement += `\nCurrent channel sentiment: ${conversational.currentSentiment}`;
        }

        // Add temporal context
        if (temporal.isMarketHours) {
            enhancement += `\nMarket is currently ${temporal.marketSession}`;
        } else {
            enhancement += `\nMarket is closed (${temporal.marketSession})`;
        }

        // Add relational context
        if (relational.relatedTickers.length > 0) {
            enhancement += `\nRelated tickers to consider: ${relational.relatedTickers.slice(0, 3).join(', ')}`;
        }

        // Add predictive context
        if (predictive.likelyNextQuestions.length > 0) {
            enhancement += `\nUsers might also ask about: ${predictive.likelyNextQuestions.slice(0, 2).join(', ')}`;
        }

        // Pattern-based enhancements
        if (conversational.isFollowUp) {
            enhancement += `\nThis appears to be a follow-up question. Reference previous discussion.`;
        }

        if (conversational.hasReferences) {
            enhancement += `\nQuery contains references. Connect to recent topics.`;
        }

        if (conversational.needsExpansion) {
            enhancement += `\nUser is requesting expansion. Provide comprehensive details.`;
        }

        return basePrompt + enhancement + `\n\nRespond naturally, incorporating this context where relevant.`;
    }

    // Helper methods (simplified implementations)
    getCurrentMarketSession(now) {
        const hour = now.getHours();
        if (hour >= 4 && hour < 9) return 'pre-market';
        if (hour >= 9 && hour < 16) return 'market hours';
        if (hour >= 16 && hour < 20) return 'after-hours';
        return 'closed';
    }

    isMarketOpen(now) {
        const day = now.getDay();
        const hour = now.getHours();
        return day >= 1 && day <= 5 && hour >= 9 && hour < 16;
    }

    getRecentActivityMetrics(channelId) {
        const history = this.chatHistoryManager.getChatHistory(channelId, 20);
        const now = Date.now();
        const recentMessages = history.filter(msg => now - msg.timestamp < 3600000); // Last hour

        return {
            level: recentMessages.length > 10 ? 'high' : recentMessages.length > 5 ? 'medium' : 'low',
            peakTime: this.findPeakTime(history),
            quietPeriods: this.findQuietPeriods(history)
        };
    }

    findRelatedTickers(tickers) {
        // Simplified - in reality, you'd use market data to find correlations
        const sectorMap = {
            'AAPL': ['MSFT', 'GOOGL', 'TSLA'],
            'TSLA': ['AAPL', 'NIO', 'RIVN'],
            'SPY': ['QQQ', 'IWM', 'DIA']
        };

        const related = new Set();
        tickers.forEach(ticker => {
            const relatedTickers = sectorMap[ticker] || [];
            relatedTickers.forEach(related.add, related);
        });

        return Array.from(related);
    }

    predictNextQuestions(query, channelId) {
        const context = this.chatHistoryManager.analyzeRecentChat(channelId);
        const predictions = [];

        // Simple pattern-based predictions
        if (query.toLowerCase().includes('price')) {
            predictions.push('technical analysis', 'support/resistance levels');
        }
        if (query.toLowerCase().includes('buy') || query.toLowerCase().includes('sell')) {
            predictions.push('risk management', 'position sizing');
        }

        return predictions;
    }

    getStats() {
        return {
            ...this.stats.getStats(),
            activeThreads: this.conversationThreads.size,
            contextPatterns: Object.keys(this.contextPatterns).length
        };
    }

    // Placeholder methods for complex implementations
    getHistoricalTopics(channelId) { return []; }
    clusterTopics(topics) { return []; }
    findSentimentCorrelations(channelId) { return []; }
    findRecurringTopics(topics) { return []; }
    analyzeTopicEvolution(channelId) { return {}; }
    identifyUserInterests(channelId) { return []; }
    findSimilarDiscussions(query) { return []; }
    getTrendingTopics() { return []; }
    analyzeQueryPatterns(query, channelId) { return {}; }
    analyzeTrends(channelId) { return { emerging: [], declining: [], cyclical: [] }; }
    suggestRelatedTopics(query, channelId) { return []; }
    anticipateUserNeeds(patterns) { return []; }
    determineOptimalLength(query, channelId) { return 'medium'; }
    determineResponseStyle(channelId) { return 'conversational'; }
    predictNeededTools(query, patterns) { return []; }
    getLastBotResponse(channelId) { return null; }
    hasExpandableContent(channelId) { return false; }
    getNextMarketEvent() { return 'Market open: 9:30 AM EST'; }
    findPeakTime(history) { return '10:00 AM'; }
    findQuietPeriods(history) { return ['12:00 PM - 1:00 PM']; }
}

module.exports = ContextManager;