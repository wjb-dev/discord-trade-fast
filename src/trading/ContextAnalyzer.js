// src/trading/ContextAnalyzer.js
const config = require('../config');
const logger = require('../core/Logger');

class ContextAnalyzer {
    constructor() {
        this.chatConfig = config.getChatConfig();

        // Advanced pattern matching
        this.patterns = {
            tickers: [
                /\$([A-Z]{1,6})\b/g,           // $AAPL format
                /\b([A-Z]{2,5})\/([A-Z]{2,5})\b/g, // BTC/USD format
                /\b([A-Z]{1,5})\s+(?:stock|shares|calls|puts|options)\b/gi, // Context-based
                /\b(SPY|QQQ|IWM|VIX|DIA|XLF|XLE|XLK|XLV|XLI|XLP|XLY|XLU|XLRE|XLB)\b/g // ETFs
            ],
            sentiment: {
                bullish: /\b(?:bull|bullish|pump|moon|buy|long|calls|rally|surge|breakout|up|rise|gain|strong|positive|optimistic|confident|hodl|diamond.?hands)\b/gi,
                bearish: /\b(?:bear|bearish|dump|crash|sell|short|puts|decline|drop|correction|down|fall|loss|weak|negative|pessimistic|paper.?hands|capitulation)\b/gi,
                uncertain: /\b(?:unsure|maybe|possibly|might|could|uncertain|confused|mixed|sideways|choppy|unclear|indecisive)\b/gi,
                fear: /\b(?:scared|afraid|worried|panic|fearful|nervous|anxious|stressed|fomo|fear)\b/gi,
                greed: /\b(?:greedy|fomo|euphoric|manic|overconfident|yolo|all.?in|leveraged|margin)\b/gi
            },
            timeframes: /\b(?:1m|5m|15m|30m|1h|4h|daily|weekly|monthly|short.?term|long.?term|intraday|swing|scalping|day.?trading|position)\b/gi,
            topics: {
                technical: /\b(?:technical.?analysis|chart|support|resistance|moving.?average|rsi|macd|bollinger|fibonacci|breakout|pattern|trend|volume)\b/gi,
                fundamental: /\b(?:earnings|revenue|profit|eps|pe.?ratio|book.?value|fundamentals|balance.?sheet|cash.?flow|guidance|outlook)\b/gi,
                macro: /\b(?:fed|inflation|gdp|unemployment|rates|monetary.?policy|fiscal.?policy|cpi|ppi|fomc|powell|economy|recession)\b/gi,
                crypto: /\b(?:bitcoin|ethereum|crypto|blockchain|defi|nft|altcoin|stablecoin|mining|wallet|exchange)\b/gi,
                options: /\b(?:options|calls|puts|strike|expiry|theta|delta|gamma|vega|iv|implied.?volatility|dte)\b/gi,
                market: /\b(?:market.?makers|liquidity|volatility|correlation|beta|alpha|sector.?rotation|rotation)\b/gi
            },
            risk: {
                high: /\b(?:yolo|all.?in|life.?savings|mortgage|leverage|margin|100%|entire.?portfolio)\b/gi,
                medium: /\b(?:significant|large.?position|concentrated|overweight|risky)\b/gi,
                management: /\b(?:stop.?loss|risk.?management|position.?sizing|diversification|hedge|insurance)\b/gi
            },
            emotions: {
                excitement: /\b(?:excited|thrilled|pumped|hyped|euphoric|ecstatic)\b/gi,
                anxiety: /\b(?:nervous|worried|scared|anxious|stressed|panic)\b/gi,
                confidence: /\b(?:confident|sure|certain|convinced|bullish)\b/gi,
                doubt: /\b(?:doubt|unsure|uncertain|skeptical|worried)\b/gi
            },
            actions: {
                buying: /\b(?:buying|bought|purchase|accumulating|adding|going.?long|calls)\b/gi,
                selling: /\b(?:selling|sold|exit|taking.?profit|closing|going.?short|puts)\b/gi,
                holding: /\b(?:holding|hodl|diamond.?hands|keeping|maintaining)\b/gi,
                watching: /\b(?:watching|monitoring|tracking|eyeing|considering)\b/gi
            }
        };

        // Ticker validation lists
        this.validTickers = new Set([
            // Major stocks
            'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'TSLA', 'META', 'NVDA', 'NFLX',
            // Major ETFs
            'SPY', 'QQQ', 'IWM', 'VIX', 'DIA', 'XLF', 'XLE', 'XLK', 'XLV',
            // Major crypto
            'BTC', 'ETH', 'ADA', 'SOL', 'DOT', 'LINK', 'UNI', 'MATIC'
        ]);

        this.commonWords = new Set([
            'THE', 'AND', 'OR', 'FOR', 'TO', 'IN', 'ON', 'AT', 'BY', 'IS', 'ARE', 'WAS', 'WERE',
            'YES', 'NO', 'NOT', 'BUT', 'CAN', 'WILL', 'GET', 'GOT', 'HAD', 'HAS', 'NOW', 'NEW'
        ]);
    }

    /**
     * Analyze context from a collection of messages
     * @param {Array} messages - Array of message objects
     * @param {Object} options - Analysis options
     * @returns {Object} - Comprehensive context analysis
     */
    analyzeMessageContext(messages, options = {}) {
        if (!messages || messages.length === 0) {
            return this.getEmptyContext();
        }

        const lookback = options.lookback || this.chatConfig.contextLookback;
        const recentMessages = this.getRecentMessages(messages, lookback);

        // Extract all pattern matches
        const extracted = this.extractAllPatterns(recentMessages);

        // Perform advanced analysis
        const analysis = {
            // Basic extractions
            tickers: extracted.tickers,
            sentiments: extracted.sentiments,
            timeframes: extracted.timeframes,
            topics: extracted.topics,
            questions: extracted.questions,

            // Advanced analysis
            overallSentiment: this.calculateOverallSentiment(extracted.sentiments),
            sentimentDistribution: this.calculateSentimentDistribution(extracted.sentiments),
            dominantTopic: this.identifyDominantTopic(extracted.topics),
            riskLevel: this.assessRiskLevel(extracted.risk),
            emotionalTone: this.analyzeEmotionalTone(extracted.emotions),
            tradingActions: this.analyzeActions(extracted.actions),

            // Message metrics
            messageCount: recentMessages.length,
            participantCount: new Set(recentMessages.map(m => m.author)).length,
            activityLevel: this.calculateActivityLevel(recentMessages),
            urgencyLevel: this.calculateUrgencyLevel(recentMessages),

            // Time-based analysis
            temporalPatterns: this.analyzeTemporalPatterns(recentMessages),
            conversationFlow: this.analyzeConversationFlow(recentMessages),

            // Quality metrics
            informationDensity: this.calculateInformationDensity(recentMessages),
            coherence: this.calculateCoherence(recentMessages),

            // Meta information
            timestamp: new Date().toISOString(),
            lookbackUsed: lookback,
            analysisOptions: options
        };

        logger.debug('Context analysis completed', {
            messageCount: recentMessages.length,
            tickers: analysis.tickers.length,
            overallSentiment: analysis.overallSentiment,
            dominantTopic: analysis.dominantTopic
        });

        return analysis;
    }

    /**
     * Extract all patterns from messages
     * @param {Array} messages - Messages to analyze
     * @returns {Object} - Extracted patterns
     */
    extractAllPatterns(messages) {
        const extracted = {
            tickers: new Set(),
            sentiments: [],
            timeframes: new Set(),
            topics: {},
            questions: [],
            risk: [],
            emotions: {},
            actions: {}
        };

        messages.forEach(message => {
            const content = message.content;

            // Extract tickers
            this.extractTickers(content, extracted.tickers);

            // Extract sentiments
            this.extractSentiments(content, extracted.sentiments);

            // Extract timeframes
            this.extractTimeframes(content, extracted.timeframes);

            // Extract topics
            this.extractTopics(content, extracted.topics);

            // Extract questions
            this.extractQuestions(message, extracted.questions);

            // Extract risk indicators
            this.extractRiskIndicators(content, extracted.risk);

            // Extract emotions
            this.extractEmotions(content, extracted.emotions);

            // Extract actions
            this.extractActions(content, extracted.actions);
        });

        // Convert sets to arrays and process
        return {
            tickers: Array.from(extracted.tickers),
            sentiments: extracted.sentiments,
            timeframes: Array.from(extracted.timeframes),
            topics: this.processTopics(extracted.topics),
            questions: extracted.questions.slice(-10), // Keep last 10 questions
            risk: extracted.risk,
            emotions: extracted.emotions,
            actions: extracted.actions
        };
    }

    /**
     * Extract ticker symbols from content
     * @param {string} content - Message content
     * @param {Set} tickers - Set to add tickers to
     */
    extractTickers(content, tickers) {
        this.patterns.tickers.forEach(pattern => {
            const matches = content.match(pattern);
            if (matches) {
                matches.forEach(match => {
                    const ticker = this.cleanTicker(match);
                    if (this.isValidTicker(ticker)) {
                        tickers.add(match); // Keep original format
                    }
                });
            }
        });
    }

    /**
     * Extract sentiment indicators from content
     * @param {string} content - Message content
     * @param {Array} sentiments - Array to add sentiments to
     */
    extractSentiments(content, sentiments) {
        Object.entries(this.patterns.sentiment).forEach(([sentiment, pattern]) => {
            const matches = content.match(pattern);
            if (matches) {
                matches.forEach(() => sentiments.push(sentiment));
            }
        });
    }

    /**
     * Extract timeframes from content
     * @param {string} content - Message content
     * @param {Set} timeframes - Set to add timeframes to
     */
    extractTimeframes(content, timeframes) {
        const matches = content.match(this.patterns.timeframes);
        if (matches) {
            matches.forEach(match => timeframes.add(match.toLowerCase()));
        }
    }

    /**
     * Extract topics from content
     * @param {string} content - Message content
     * @param {Object} topics - Object to add topics to
     */
    extractTopics(content, topics) {
        Object.entries(this.patterns.topics).forEach(([category, pattern]) => {
            const matches = content.match(pattern);
            if (matches) {
                if (!topics[category]) topics[category] = [];
                matches.forEach(match => topics[category].push(match.toLowerCase()));
            }
        });
    }

    /**
     * Extract questions from message
     * @param {Object} message - Message object
     * @param {Array} questions - Array to add questions to
     */
    extractQuestions(message, questions) {
        if (message.content.includes('?')) {
            questions.push({
                content: message.content,
                author: message.author,
                timestamp: message.timestamp
            });
        }
    }

    /**
     * Extract risk indicators from content
     * @param {string} content - Message content
     * @param {Array} risk - Array to add risk indicators to
     */
    extractRiskIndicators(content, risk) {
        Object.entries(this.patterns.risk).forEach(([level, pattern]) => {
            const matches = content.match(pattern);
            if (matches) {
                matches.forEach(match => risk.push({ level, indicator: match.toLowerCase() }));
            }
        });
    }

    /**
     * Extract emotions from content
     * @param {string} content - Message content
     * @param {Object} emotions - Object to add emotions to
     */
    extractEmotions(content, emotions) {
        Object.entries(this.patterns.emotions).forEach(([emotion, pattern]) => {
            const matches = content.match(pattern);
            if (matches) {
                if (!emotions[emotion]) emotions[emotion] = 0;
                emotions[emotion] += matches.length;
            }
        });
    }

    /**
     * Extract trading actions from content
     * @param {string} content - Message content
     * @param {Object} actions - Object to add actions to
     */
    extractActions(content, actions) {
        Object.entries(this.patterns.actions).forEach(([action, pattern]) => {
            const matches = content.match(pattern);
            if (matches) {
                if (!actions[action]) actions[action] = 0;
                actions[action] += matches.length;
            }
        });
    }

    /**
     * Clean ticker symbol
     * @param {string} ticker - Raw ticker match
     * @returns {string} - Cleaned ticker
     */
    cleanTicker(ticker) {
        return ticker.replace(/[$\s]/g, '').toUpperCase();
    }

    /**
     * Validate ticker symbol
     * @param {string} ticker - Ticker to validate
     * @returns {boolean} - True if valid
     */
    isValidTicker(ticker) {
        // Length check
        if (ticker.length < 1 || ticker.length > 6) return false;

        // Format check
        if (!/^[A-Z]+$/.test(ticker)) return false;

        // Common words filter
        if (this.commonWords.has(ticker)) return false;

        // Known ticker check (if available)
        if (this.validTickers.has(ticker)) return true;

        // Additional heuristics for unknown tickers
        return ticker.length >= 2 && ticker.length <= 5;
    }

    /**
     * Calculate overall sentiment
     * @param {Array} sentiments - Array of sentiment indicators
     * @returns {string} - Overall sentiment
     */
    calculateOverallSentiment(sentiments) {
        if (sentiments.length === 0) return 'neutral';

        const counts = sentiments.reduce((acc, sentiment) => {
            acc[sentiment] = (acc[sentiment] || 0) + 1;
            return acc;
        }, {});

        const bullish = (counts.bullish || 0) + (counts.greed || 0);
        const bearish = (counts.bearish || 0) + (counts.fear || 0);
        const uncertain = counts.uncertain || 0;

        if (bullish > bearish + uncertain) return 'bullish';
        if (bearish > bullish + uncertain) return 'bearish';
        if (uncertain > bullish + bearish) return 'uncertain';

        return 'mixed';
    }

    /**
     * Calculate sentiment distribution
     * @param {Array} sentiments - Array of sentiment indicators
     * @returns {Object} - Sentiment distribution
     */
    calculateSentimentDistribution(sentiments) {
        const total = sentiments.length;
        if (total === 0) return {};

        const counts = sentiments.reduce((acc, sentiment) => {
            acc[sentiment] = (acc[sentiment] || 0) + 1;
            return acc;
        }, {});

        const distribution = {};
        Object.entries(counts).forEach(([sentiment, count]) => {
            distribution[sentiment] = (count / total * 100).toFixed(1) + '%';
        });

        return distribution;
    }

    /**
     * Identify dominant topic
     * @param {Object} topics - Topics object
     * @returns {string} - Dominant topic
     */
    identifyDominantTopic(topics) {
        if (!topics || Object.keys(topics).length === 0) return 'general';

        let maxCount = 0;
        let dominantTopic = 'general';

        Object.entries(topics).forEach(([category, items]) => {
            if (items.length > maxCount) {
                maxCount = items.length;
                dominantTopic = category;
            }
        });

        return dominantTopic;
    }

    /**
     * Assess risk level from risk indicators
     * @param {Array} riskIndicators - Risk indicators
     * @returns {string} - Risk level
     */
    assessRiskLevel(riskIndicators) {
        if (!riskIndicators || riskIndicators.length === 0) return 'low';

        const riskScores = {
            high: 3,
            medium: 2,
            management: -1 // Risk management reduces risk
        };

        const totalScore = riskIndicators.reduce((sum, indicator) => {
            return sum + (riskScores[indicator.level] || 0);
        }, 0);

        if (totalScore >= 6) return 'very_high';
        if (totalScore >= 3) return 'high';
        if (totalScore >= 1) return 'medium';
        return 'low';
    }

    /**
     * Analyze emotional tone
     * @param {Object} emotions - Emotions object
     * @returns {Object} - Emotional analysis
     */
    analyzeEmotionalTone(emotions) {
        const total = Object.values(emotions).reduce((sum, count) => sum + count, 0);
        if (total === 0) return { tone: 'neutral', intensity: 0 };

        const dominantEmotion = Object.entries(emotions)
            .sort(([,a], [,b]) => b - a)[0];

        return {
            tone: dominantEmotion ? dominantEmotion[0] : 'neutral',
            intensity: total,
            distribution: emotions
        };
    }

    /**
     * Analyze trading actions
     * @param {Object} actions - Actions object
     * @returns {Object} - Action analysis
     */
    analyzeActions(actions) {
        const total = Object.values(actions).reduce((sum, count) => sum + count, 0);
        if (total === 0) return { trend: 'neutral', activity: 0 };

        const buying = (actions.buying || 0);
        const selling = (actions.selling || 0);
        const holding = (actions.holding || 0);
        const watching = (actions.watching || 0);

        let trend = 'neutral';
        if (buying > selling + holding) trend = 'accumulating';
        else if (selling > buying + holding) trend = 'distributing';
        else if (holding > buying + selling) trend = 'holding';
        else if (watching > buying + selling) trend = 'observing';

        return {
            trend,
            activity: total,
            breakdown: actions
        };
    }

    /**
     * Get recent messages based on lookback
     * @param {Array} messages - All messages
     * @param {number} lookback - Number of messages to include
     * @returns {Array} - Recent messages
     */
    getRecentMessages(messages, lookback) {
        return messages
            .filter(msg => !msg.isBot) // Exclude bot messages
            .slice(-lookback);
    }

    /**
     * Calculate activity level
     * @param {Array} messages - Messages to analyze
     * @returns {string} - Activity level
     */
    calculateActivityLevel(messages) {
        const timeWindow = 60 * 60 * 1000; // 1 hour
        const now = Date.now();
        const recentCount = messages.filter(msg =>
            now - new Date(msg.timestamp).getTime() < timeWindow
        ).length;

        if (recentCount >= 20) return 'high';
        if (recentCount >= 5) return 'medium';
        return 'low';
    }

    /**
     * Calculate urgency level based on indicators
     * @param {Array} messages - Messages to analyze
     * @returns {string} - Urgency level
     */
    calculateUrgencyLevel(messages) {
        const urgencyWords = /\b(?:urgent|asap|quickly|now|immediately|breaking|alert|emergency)\b/gi;
        const exclamationCount = messages.reduce((count, msg) =>
            count + (msg.content.match(/!/g) || []).length, 0);
        const urgentMessages = messages.filter(msg => urgencyWords.test(msg.content)).length;

        if (urgentMessages > 2 || exclamationCount > 10) return 'high';
        if (urgentMessages > 0 || exclamationCount > 3) return 'medium';
        return 'low';
    }

    /**
     * Process topics object to array format
     * @param {Object} topics - Raw topics object
     * @returns {Array} - Processed topics array
     */
    processTopics(topics) {
        const processed = [];
        Object.entries(topics).forEach(([category, items]) => {
            const uniqueItems = [...new Set(items)];
            uniqueItems.forEach(item => {
                processed.push({ category, item, count: items.filter(i => i === item).length });
            });
        });
        return processed.sort((a, b) => b.count - a.count);
    }

    /**
     * Analyze temporal patterns in messages
     * @param {Array} messages - Messages to analyze
     * @returns {Object} - Temporal patterns
     */
    analyzeTemporalPatterns(messages) {
        // Placeholder for temporal analysis
        return {
            peakHours: [],
            messageFrequency: 'steady',
            trends: []
        };
    }

    /**
     * Analyze conversation flow
     * @param {Array} messages - Messages to analyze
     * @returns {Object} - Conversation flow analysis
     */
    analyzeConversationFlow(messages) {
        // Placeholder for conversation flow analysis
        return {
            coherence: 'good',
            topicShifts: 0,
            engagement: 'active'
        };
    }

    /**
     * Calculate information density
     * @param {Array} messages - Messages to analyze
     * @returns {number} - Information density score
     */
    calculateInformationDensity(messages) {
        // Placeholder for information density calculation
        return 0.7;
    }

    /**
     * Calculate coherence score
     * @param {Array} messages - Messages to analyze
     * @returns {number} - Coherence score
     */
    calculateCoherence(messages) {
        // Placeholder for coherence calculation
        return 0.8;
    }

    /**
     * Get empty context structure
     * @returns {Object} - Empty context
     */
    getEmptyContext() {
        return {
            tickers: [],
            sentiments: [],
            timeframes: [],
            topics: [],
            questions: [],
            overallSentiment: 'neutral',
            sentimentDistribution: {},
            dominantTopic: 'general',
            riskLevel: 'low',
            emotionalTone: { tone: 'neutral', intensity: 0 },
            tradingActions: { trend: 'neutral', activity: 0 },
            messageCount: 0,
            participantCount: 0,
            activityLevel: 'low',
            urgencyLevel: 'low',
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Get context analyzer statistics
     * @returns {Object} - Statistics
     */
    getStats() {
        return {
            patterns: {
                tickerPatterns: this.patterns.tickers.length,
                sentimentPatterns: Object.keys(this.patterns.sentiment).length,
                topicCategories: Object.keys(this.patterns.topics).length
            },
            validation: {
                validTickers: this.validTickers.size,
                commonWords: this.commonWords.size
            }
        };
    }
}

module.exports = ContextAnalyzer;