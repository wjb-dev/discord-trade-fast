// src/trading/InsightsGenerator.js
const config = require('../config');
const logger = require('../core/Logger');

class InsightsGenerator {
    constructor(aiProcessor, contextAnalyzer) {
        this.aiProcessor = aiProcessor;
        this.contextAnalyzer = contextAnalyzer;
        this.insightsConfig = config.getInsightsConfig();
        this.chatConfig = config.getChatConfig();

        // Cache for generated insights
        this.insightsCache = new Map();
        this.cacheTimeout = 300000; // 5 minutes

        // Statistics tracking
        this.insightsGenerated = 0;
        this.insightsRequested = 0;
        this.cacheHits = 0;

        this.startCleanupTimer();
    }

    /**
     * Generate comprehensive trading insights from chat history
     * @param {Array} messages - Array of chat messages
     * @param {string} channelName - Channel name
     * @param {Object} options - Generation options
     * @returns {Object} - Generated insights
     */
    async generateTradingInsights(messages, channelName, options = {}) {
        const startTime = Date.now();
        this.insightsRequested++;

        try {
            // Check cache first
            const cacheKey = this.generateCacheKey(messages, channelName, options);
            const cached = this.getFromCache(cacheKey);
            if (cached) {
                this.cacheHits++;
                return {
                    ...cached,
                    fromCache: true,
                    generationTime: Date.now() - startTime
                };
            }

            // Validate input
            if (!messages || messages.length === 0) {
                return {
                    success: false,
                    error: 'No messages provided for analysis'
                };
            }

            // Analyze context first
            const contextAnalysis = this.contextAnalyzer.analyzeMessageContext(messages);

            // Generate different types of insights
            const insights = await this.generateMultiTypeInsights(
                messages,
                channelName,
                contextAnalysis,
                options
            );

            // Post-process and enrich insights
            const enrichedInsights = await this.enrichInsights(insights, contextAnalysis);

            const result = {
                success: true,
                insights: enrichedInsights,
                metadata: {
                    messagesAnalyzed: messages.length,
                    channelName,
                    contextAnalysis,
                    generationTime: Date.now() - startTime,
                    timestamp: new Date().toISOString(),
                    participants: [...new Set(messages.map(m => m.author))].length,
                    timespan: {
                        start: messages[0]?.timestamp,
                        end: messages[messages.length - 1]?.timestamp
                    }
                }
            };

            // Cache the result
            this.cacheResult(cacheKey, result);
            this.insightsGenerated++;

            logger.info('Trading insights generated', {
                channelName,
                messagesAnalyzed: messages.length,
                insightTypes: Object.keys(enrichedInsights),
                generationTime: result.metadata.generationTime
            });

            return result;

        } catch (error) {
            logger.error('Failed to generate trading insights:', error);
            return {
                success: false,
                error: error.message,
                generationTime: Date.now() - startTime
            };
        }
    }

    /**
     * Generate multiple types of insights
     * @param {Array} messages - Chat messages
     * @param {string} channelName - Channel name
     * @param {Object} contextAnalysis - Context analysis results
     * @param {Object} options - Generation options
     * @returns {Object} - Multiple insight types
     */
    async generateMultiTypeInsights(messages, channelName, contextAnalysis, options) {
        const insights = {};

        // Market sentiment analysis
        if (this.shouldGenerateInsight('sentiment', options)) {
            insights.sentiment = await this.generateSentimentInsights(
                messages,
                contextAnalysis
            );
        }

        // Trading themes and patterns
        if (this.shouldGenerateInsight('themes', options)) {
            insights.themes = await this.generateThemeInsights(
                messages,
                contextAnalysis
            );
        }

        // Risk awareness analysis
        if (this.shouldGenerateInsight('risk', options)) {
            insights.risk = await this.generateRiskInsights(
                messages,
                contextAnalysis
            );
        }

        // Educational opportunities
        if (this.shouldGenerateInsight('educational', options)) {
            insights.educational = await this.generateEducationalInsights(
                messages,
                contextAnalysis
            );
        }

        // Market timing and events
        if (this.shouldGenerateInsight('timing', options)) {
            insights.timing = await this.generateTimingInsights(
                messages,
                contextAnalysis
            );
        }

        // Community engagement metrics
        if (this.shouldGenerateInsight('engagement', options)) {
            insights.engagement = this.generateEngagementMetrics(
                messages,
                contextAnalysis
            );
        }

        return insights;
    }

    /**
     * Generate sentiment-focused insights
     * @param {Array} messages - Chat messages
     * @param {Object} contextAnalysis - Context analysis
     * @returns {Object} - Sentiment insights
     */
    async generateSentimentInsights(messages, contextAnalysis) {
        const sentimentData = {
            overall: contextAnalysis.overallSentiment,
            distribution: contextAnalysis.sentimentDistribution || {},
            trends: this.analyzeSentimentTrends(messages),
            influencers: this.identifySentimentInfluencers(messages),
            volatility: this.calculateSentimentVolatility(messages)
        };

        const prompt = `Analyze the trading sentiment from this chat data:
        
Overall Sentiment: ${sentimentData.overall}
Sentiment Distribution: ${JSON.stringify(sentimentData.distribution)}
Tickers Discussed: ${contextAnalysis.tickers.join(', ')}
Message Count: ${messages.length}

Provide insights on:
- What's driving the current sentiment
- How sentiment has changed over the conversation
- Which assets are generating the most emotional responses
- Warning signs of FOMO or panic
- Sentiment-based trading opportunities or risks`;

        try {
            const aiResponse = await this.aiProcessor.model.invoke([{ content: prompt }]);
            return {
                analysis: aiResponse.content,
                data: sentimentData,
                confidence: this.calculateConfidence(sentimentData),
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            logger.error('Failed to generate sentiment insights:', error);
            return {
                analysis: 'Unable to generate sentiment analysis at this time.',
                data: sentimentData,
                confidence: 0,
                error: error.message
            };
        }
    }

    /**
     * Generate theme and pattern insights
     * @param {Array} messages - Chat messages
     * @param {Object} contextAnalysis - Context analysis
     * @returns {Object} - Theme insights
     */
    async generateThemeInsights(messages, contextAnalysis) {
        const themes = {
            dominantTopics: contextAnalysis.topics.slice(0, 5),
            emergingTrends: this.identifyEmergingTrends(messages),
            discussionPatterns: this.analyzeDiscussionPatterns(messages),
            correlations: this.findTopicCorrelations(messages),
            intensity: this.measureTopicIntensity(messages)
        };

        const prompt = `Analyze the trading themes and patterns from this discussion:

Dominant Topics: ${themes.dominantTopics.join(', ')}
Tickers: ${contextAnalysis.tickers.join(', ')}
Timeframes: ${contextAnalysis.timeframes.join(', ')}
Recurring Patterns: ${JSON.stringify(themes.discussionPatterns)}

Identify:
- Major themes driving the conversation
- Emerging trends worth watching
- Connections between different topics
- Shifts in discussion focus
- Actionable insights from the patterns`;

        try {
            const aiResponse = await this.aiProcessor.model.invoke([{ content: prompt }]);
            return {
                analysis: aiResponse.content,
                themes: themes,
                confidence: this.calculateConfidence(themes),
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            logger.error('Failed to generate theme insights:', error);
            return {
                analysis: 'Unable to generate theme analysis at this time.',
                themes: themes,
                confidence: 0,
                error: error.message
            };
        }
    }

    /**
     * Generate risk awareness insights
     * @param {Array} messages - Chat messages
     * @param {Object} contextAnalysis - Context analysis
     * @returns {Object} - Risk insights
     */
    async generateRiskInsights(messages, contextAnalysis) {
        const riskFactors = {
            concentrationRisk: this.assessConcentrationRisk(contextAnalysis),
            sentimentExtremes: this.identifySentimentExtremes(messages),
            leverageDiscussion: this.detectLeverageReferences(messages),
            timingRisks: this.assessTimingRisks(messages),
            educationGaps: this.identifyEducationGaps(messages)
        };

        const prompt = `Analyze risk factors from this trading discussion:

Tickers Concentration: ${contextAnalysis.tickers.join(', ')}
Sentiment Extremes: ${JSON.stringify(riskFactors.sentimentExtremes)}
Risk Indicators: ${JSON.stringify(riskFactors)}

Provide risk assessment on:
- Concentration risks in discussed assets
- Signs of excessive risk-taking
- Educational gaps that could lead to losses
- Market timing risks
- Recommendations for better risk management`;

        try {
            const aiResponse = await this.aiProcessor.model.invoke([{ content: prompt }]);
            return {
                analysis: aiResponse.content,
                riskFactors: riskFactors,
                riskLevel: this.calculateOverallRiskLevel(riskFactors),
                recommendations: this.generateRiskRecommendations(riskFactors),
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            logger.error('Failed to generate risk insights:', error);
            return {
                analysis: 'Unable to generate risk analysis at this time.',
                riskFactors: riskFactors,
                riskLevel: 'unknown',
                error: error.message
            };
        }
    }

    /**
     * Generate educational insights
     * @param {Array} messages - Chat messages
     * @param {Object} contextAnalysis - Context analysis
     * @returns {Object} - Educational insights
     */
    async generateEducationalInsights(messages, contextAnalysis) {
        const educationalOpportunities = {
            questionsAsked: contextAnalysis.questions.slice(0, 10),
            knowledgeGaps: this.identifyKnowledgeGaps(messages),
            misconceptions: this.detectMisconceptions(messages),
            learningMoments: this.identifyLearningMoments(messages),
            resourceNeeds: this.assessResourceNeeds(messages)
        };

        const prompt = `Identify educational opportunities from this trading discussion:

Questions Asked: ${educationalOpportunities.questionsAsked.map(q => q.content).join('; ')}
Knowledge Gaps: ${educationalOpportunities.knowledgeGaps.join(', ')}
Topics: ${contextAnalysis.topics.join(', ')}

Provide educational insights on:
- Key concepts that need clarification
- Common misconceptions to address
- Learning opportunities for the community
- Resources that would be helpful
- Ways to improve trading education`;

        try {
            const aiResponse = await this.aiProcessor.model.invoke([{ content: prompt }]);
            return {
                analysis: aiResponse.content,
                opportunities: educationalOpportunities,
                priority: this.prioritizeEducationalNeeds(educationalOpportunities),
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            logger.error('Failed to generate educational insights:', error);
            return {
                analysis: 'Unable to generate educational analysis at this time.',
                opportunities: educationalOpportunities,
                error: error.message
            };
        }
    }

    /**
     * Generate timing and market event insights
     * @param {Array} messages - Chat messages
     * @param {Object} contextAnalysis - Context analysis
     * @returns {Object} - Timing insights
     */
    async generateTimingInsights(messages, contextAnalysis) {
        const timingData = {
            urgencyIndicators: this.detectUrgencyIndicators(messages),
            eventReferences: this.extractEventReferences(messages),
            timeframeAnalysis: this.analyzeTimeframes(contextAnalysis.timeframes),
            marketHours: this.analyzeMarketHoursContext(messages),
            catalysts: this.identifyCatalysts(messages)
        };

        return {
            analysis: `Timing analysis for ${contextAnalysis.tickers.join(', ')}`,
            timingData: timingData,
            recommendations: this.generateTimingRecommendations(timingData),
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Generate engagement metrics
     * @param {Array} messages - Chat messages
     * @param {Object} contextAnalysis - Context analysis
     * @returns {Object} - Engagement metrics
     */
    generateEngagementMetrics(messages, contextAnalysis) {
        return {
            participationRate: this.calculateParticipationRate(messages),
            messageDistribution: this.analyzeMessageDistribution(messages),
            topicEngagement: this.measureTopicEngagement(messages, contextAnalysis),
            responsePatterns: this.analyzeResponsePatterns(messages),
            communityHealth: this.assessCommunityHealth(messages),
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Enrich insights with additional context and recommendations
     * @param {Object} insights - Generated insights
     * @param {Object} contextAnalysis - Context analysis
     * @returns {Object} - Enriched insights
     */
    async enrichInsights(insights, contextAnalysis) {
        const enriched = { ...insights };

        // Add cross-insight correlations
        enriched.correlations = this.findInsightCorrelations(insights);

        // Add actionable recommendations
        enriched.recommendations = this.generateActionableRecommendations(insights, contextAnalysis);

        // Add confidence scoring
        enriched.confidence = this.calculateOverallConfidence(insights);

        // Add priority ranking
        enriched.priorities = this.rankInsightPriorities(insights);

        return enriched;
    }

    // Helper methods for analysis

    /**
     * Analyze sentiment trends over time
     * @param {Array} messages - Chat messages
     * @returns {Object} - Sentiment trends
     */
    analyzeSentimentTrends(messages) {
        const timeWindows = this.createTimeWindows(messages, 10); // 10 time segments
        return timeWindows.map(window => ({
            start: window.start,
            end: window.end,
            sentiment: this.contextAnalyzer.calculateSentiment(window.messages),
            intensity: window.messages.length
        }));
    }

    /**
     * Create time windows from messages
     * @param {Array} messages - Chat messages
     * @param {number} segments - Number of time segments
     * @returns {Array} - Time windows
     */
    createTimeWindows(messages, segments) {
        if (messages.length === 0) return [];

        const sortedMessages = messages.sort((a, b) =>
            new Date(a.timestamp) - new Date(b.timestamp)
        );

        const start = new Date(sortedMessages[0].timestamp);
        const end = new Date(sortedMessages[sortedMessages.length - 1].timestamp);
        const windowSize = (end - start) / segments;

        const windows = [];
        for (let i = 0; i < segments; i++) {
            const windowStart = new Date(start.getTime() + i * windowSize);
            const windowEnd = new Date(start.getTime() + (i + 1) * windowSize);

            const windowMessages = sortedMessages.filter(msg => {
                const msgTime = new Date(msg.timestamp);
                return msgTime >= windowStart && msgTime < windowEnd;
            });

            if (windowMessages.length > 0) {
                windows.push({
                    start: windowStart,
                    end: windowEnd,
                    messages: windowMessages
                });
            }
        }

        return windows;
    }

    /**
     * Should generate specific insight type
     * @param {string} insightType - Type of insight
     * @param {Object} options - Generation options
     * @returns {boolean} - True if should generate
     */
    shouldGenerateInsight(insightType, options) {
        if (options.includeOnly && Array.isArray(options.includeOnly)) {
            return options.includeOnly.includes(insightType);
        }

        if (options.exclude && Array.isArray(options.exclude)) {
            return !options.exclude.includes(insightType);
        }

        return true; // Generate all by default
    }

    /**
     * Generate cache key for insights
     * @param {Array} messages - Chat messages
     * @param {string} channelName - Channel name
     * @param {Object} options - Generation options
     * @returns {string} - Cache key
     */
    generateCacheKey(messages, channelName, options) {
        const messageHash = messages.map(m => m.messageId).join(',');
        const optionsHash = JSON.stringify(options);
        return `${channelName}:${messageHash}:${optionsHash}`;
    }

    /**
     * Get insights from cache
     * @param {string} cacheKey - Cache key
     * @returns {Object|null} - Cached insights or null
     */
    getFromCache(cacheKey) {
        const cached = this.insightsCache.get(cacheKey);
        if (!cached) return null;

        if (Date.now() - cached.timestamp > this.cacheTimeout) {
            this.insightsCache.delete(cacheKey);
            return null;
        }

        return cached.data;
    }

    /**
     * Cache insights result
     * @param {string} cacheKey - Cache key
     * @param {Object} result - Insights result
     */
    cacheResult(cacheKey, result) {
        this.insightsCache.set(cacheKey, {
            data: result,
            timestamp: Date.now()
        });
    }

    /**
     * Start cleanup timer for cache
     */
    startCleanupTimer() {
        setInterval(() => {
            this.cleanupCache();
        }, 60000); // Every minute
    }

    /**
     * Clean up expired cache entries
     */
    cleanupCache() {
        const now = Date.now();
        let cleaned = 0;

        for (const [key, value] of this.insightsCache.entries()) {
            if (now - value.timestamp > this.cacheTimeout) {
                this.insightsCache.delete(key);
                cleaned++;
            }
        }

        if (cleaned > 0) {
            logger.debug(`Cleaned up ${cleaned} expired insights cache entries`);
        }
    }

    /**
     * Get insights generator statistics
     * @returns {Object} - Statistics
     */
    getStats() {
        return {
            insightsGenerated: this.insightsGenerated,
            insightsRequested: this.insightsRequested,
            cacheHits: this.cacheHits,
            cacheSize: this.insightsCache.size,
            hitRate: this.insightsRequested > 0 ?
                (this.cacheHits / this.insightsRequested * 100).toFixed(2) + '%' : '0%'
        };
    }

    // Placeholder methods for detailed analysis (to be implemented)
    identifySentimentInfluencers(messages) { return []; }
    calculateSentimentVolatility(messages) { return 0; }
    identifyEmergingTrends(messages) { return []; }
    analyzeDiscussionPatterns(messages) { return {}; }
    findTopicCorrelations(messages) { return []; }
    measureTopicIntensity(messages) { return {}; }
    assessConcentrationRisk(contextAnalysis) { return 'medium'; }
    identifySentimentExtremes(messages) { return []; }
    detectLeverageReferences(messages) { return []; }
    assessTimingRisks(messages) { return []; }
    identifyEducationGaps(messages) { return []; }
    calculateOverallRiskLevel(riskFactors) { return 'medium'; }
    generateRiskRecommendations(riskFactors) { return []; }
    identifyKnowledgeGaps(messages) { return []; }
    detectMisconceptions(messages) { return []; }
    identifyLearningMoments(messages) { return []; }
    assessResourceNeeds(messages) { return []; }
    prioritizeEducationalNeeds(opportunities) { return []; }
    detectUrgencyIndicators(messages) { return []; }
    extractEventReferences(messages) { return []; }
    analyzeTimeframes(timeframes) { return {}; }
    analyzeMarketHoursContext(messages) { return {}; }
    identifyCatalysts(messages) { return []; }
    generateTimingRecommendations(timingData) { return []; }
    calculateParticipationRate(messages) { return 0; }
    analyzeMessageDistribution(messages) { return {}; }
    measureTopicEngagement(messages, contextAnalysis) { return {}; }
    analyzeResponsePatterns(messages) { return {}; }
    assessCommunityHealth(messages) { return 'good'; }
    findInsightCorrelations(insights) { return []; }
    generateActionableRecommendations(insights, contextAnalysis) { return []; }
    calculateOverallConfidence(insights) { return 0.7; }
    rankInsightPriorities(insights) { return []; }
    calculateConfidence(data) { return 0.7; }
}

module.exports = InsightsGenerator;