// src/trading/EnhancedContextAnalyzer.js
// Enhanced context analysis for trading patterns and financial signals

const config = require('../config');
const logger = require('../core/Logger');
const constants = require('../config/constants');

/**
 * Enhanced Context Analyzer for trading conversations
 * Provides intelligent pattern recognition for financial signals and trading themes
 */
class EnhancedContextAnalyzer {
    constructor() {
        this.chatConfig = config.getChatConfig();
        
        // Trading-specific pattern recognition
        this.tradingPatterns = {
            // Price action patterns
            priceAction: {
                breakout: /\b(?:breakout|break.?out|break.?through|break.?above|break.?below)\b/gi,
                reversal: /\b(?:reversal|reversing|turning|bouncing|bounce|support|resistance)\b/gi,
                consolidation: /\b(?:consolidation|consolidating|sideways|range|channel|wedge|triangle)\b/gi,
                momentum: /\b(?:momentum|accelerating|decelerating|slowing|speeding|thrust)\b/gi
            },
            
            // Technical analysis patterns
            technical: {
                indicators: /\b(?:rsi|macd|bollinger|fibonacci|ema|sma|volume|vwap|atr|stoch|cci)\b/gi,
                patterns: /\b(?:head.?and.?shoulders|double.?top|double.?bottom|cup.?and.?handle|flag|pennant)\b/gi,
                levels: /\b(?:support|resistance|pivot|fib.?level|key.?level|critical.?level)\b/gi,
                signals: /\b(?:golden.?cross|death.?cross|bullish.?divergence|bearish.?divergence)\b/gi
            },
            
            // Market structure patterns
            marketStructure: {
                trend: /\b(?:uptrend|downtrend|trending|trend.?line|higher.?highs|lower.?lows)\b/gi,
                cycle: /\b(?:market.?cycle|business.?cycle|seasonal|cyclical|rotation|sector.?rotation)\b/gi,
                volatility: /\b(?:volatility|volatile|iv|implied.?volatility|vix|fear|greed)\b/gi,
                correlation: /\b(?:correlation|correlated|beta|alpha|diversification|hedge)\b/gi
            },
            
            // Trading strategy patterns
            strategy: {
                entry: /\b(?:entry|enter|buying|going.?long|shorting|going.?short|position|entry.?point)\b/gi,
                exit: /\b(?:exit|selling|closing|taking.?profit|stop.?loss|target|exit.?strategy)\b/gi,
                risk: /\b(?:risk.?management|position.?sizing|stop.?loss|risk.?reward|risk.?tolerance)\b/gi,
                timing: /\b(?:timing|entry.?timing|exit.?timing|market.?timing|time.?horizon)\b/gi
            },
            
            // Fundamental analysis patterns
            fundamental: {
                earnings: /\b(?:earnings|eps|revenue|profit|guidance|outlook|quarterly|annual)\b/gi,
                valuation: /\b(?:pe.?ratio|pb.?ratio|ev.?ebitda|dividend|yield|book.?value)\b/gi,
                growth: /\b(?:growth|expanding|scaling|market.?share|penetration|adoption)\b/gi,
                news: /\b(?:news|announcement|press.?release|conference.?call|analyst.?call)\b/gi
            },
            
            // Market sentiment patterns
            sentiment: {
                bullish: /\b(?:bull|bullish|pump|moon|buy|long|calls|rally|surge|breakout|up|rise|gain|strong|positive|optimistic|confident|hodl|diamond.?hands)\b/gi,
                bearish: /\b(?:bear|bearish|dump|crash|sell|short|puts|decline|drop|correction|down|fall|loss|weak|negative|pessimistic|paper.?hands|capitulation)\b/gi,
                neutral: /\b(?:neutral|sideways|choppy|consolidating|waiting|watching|monitoring)\b/gi,
                extreme: /\b(?:euphoria|mania|panic|fear|greed|fomo|capitulation|despair)\b/gi
            },
            
            // Time-based patterns
            timeframes: {
                short: /\b(?:1m|5m|15m|30m|1h|4h|intraday|scalping|day.?trading)\b/gi,
                medium: /\b(?:daily|weekly|swing|position|medium.?term)\b/gi,
                long: /\b(?:monthly|quarterly|yearly|long.?term|investment|hodl)\b/gi,
                events: /\b(?:earnings|fomc|fed|opex|expiry|dividend|split|merger)\b/gi
            }
        };
        
        // Financial signal strength indicators
        this.signalStrength = {
            strong: /\b(?:very|extremely|highly|strongly|definitely|certainly|clearly|obviously)\b/gi,
            moderate: /\b(?:moderately|somewhat|fairly|reasonably|likely|probably)\b/gi,
            weak: /\b(?:slightly|maybe|possibly|might|could|uncertain|unclear)\b/gi
        };
        
        // Trading context relevance patterns
        this.contextRelevance = {
            high: /\b(?:stock|trading|market|price|chart|analysis|strategy|portfolio|investment)\b/gi,
            medium: /\b(?:money|finance|business|company|sector|industry|economy)\b/gi,
            low: /\b(?:general|personal|life|work|family|hobby|entertainment)\b/gi
        };
        
        // Memory optimization settings
        this.memorySettings = {
            maxPatterns: constants.MEMORY.MAX_PATTERN_HISTORY,
            maxContextSize: constants.MEMORY.MAX_ANALYSIS_ENTRIES,
            cleanupInterval: constants.TIME.ONE_MINUTE,
            lastCleanup: Date.now()
        };
        
        // Pattern history for trend analysis
        this.patternHistory = new Map();
        this.contextCache = new Map();
    }
    
    /**
     * Analyze message context with enhanced trading pattern recognition
     * @param {Array} messages - Array of message objects
     * @param {Object} options - Analysis options
     * @returns {Object} - Enhanced context analysis
     */
    analyzeMessageContext(messages, options = {}) {
        if (!messages || messages.length === 0) {
            return this.getEmptyContext();
        }
        
        const startTime = Date.now();
        const lookback = options.lookback || this.chatConfig.contextLookback;
        const recentMessages = this.getRecentMessages(messages, lookback);
        
        // Perform enhanced pattern extraction
        const extracted = this.extractTradingPatterns(recentMessages);
        
        // Calculate trading context relevance score
        const contextRelevance = this.calculateTradingRelevance(extracted);
        
        // Perform advanced trading analysis
        const analysis = {
            // Core trading patterns
            tickers: extracted.tickers,
            priceAction: extracted.priceAction,
            technical: extracted.technical,
            marketStructure: extracted.marketStructure,
            strategy: extracted.strategy,
            fundamental: extracted.fundamental,
            
            // Sentiment and timing
            sentiment: extracted.sentiment,
            timeframes: extracted.timeframes,
            
            // Advanced analysis
            tradingRelevance: contextRelevance,
            signalStrength: this.calculateSignalStrength(extracted),
            patternTrends: this.analyzePatternTrends(extracted),
            marketContext: this.analyzeMarketContext(extracted),
            
            // Quality metrics
            informationDensity: this.calculateTradingInformationDensity(extracted),
            patternCoherence: this.calculatePatternCoherence(extracted),
            signalQuality: this.assessSignalQuality(extracted),
            
            // Memory optimization
            memoryUsage: this.getMemoryUsage(),
            analysisTimestamp: new Date().toISOString(),
            processingTime: Date.now() - startTime
        };
        
        // Cache analysis results
        this.cacheAnalysisResult(analysis);
        
        // Cleanup old patterns if needed
        this.cleanupOldPatterns();
        
        logger.debug('Enhanced context analysis completed', {
            messageCount: recentMessages.length,
            tradingRelevance: contextRelevance.score,
            signalQuality: analysis.signalQuality,
            processingTime: analysis.processingTime
        });
        
        return analysis;
    }
    
    /**
     * Extract trading-specific patterns from messages
     * @param {Array} messages - Messages to analyze
     * @returns {Object} - Extracted trading patterns
     */
    extractTradingPatterns(messages) {
        const extracted = {
            tickers: new Set(),
            priceAction: {},
            technical: {},
            marketStructure: {},
            strategy: {},
            fundamental: {},
            sentiment: {},
            timeframes: new Set(),
            signalStrength: new Set()
        };
        
        messages.forEach(message => {
            const content = message.content;
            const timestamp = message.timestamp || Date.now();
            
            // Extract tickers with validation
            this.extractTickers(content, extracted.tickers);
            
            // Extract trading patterns by category
            Object.keys(this.tradingPatterns).forEach(category => {
                if (!extracted[category]) extracted[category] = {};
                
                Object.keys(this.tradingPatterns[category]).forEach(patternType => {
                    const pattern = this.tradingPatterns[category][patternType];
                    const matches = content.match(pattern);
                    
                    if (matches) {
                        if (!extracted[category][patternType]) {
                            extracted[category][patternType] = [];
                        }
                        
                        matches.forEach(match => {
                            extracted[category][patternType].push({
                                pattern: match,
                                context: this.extractPatternContext(content, match),
                                timestamp: timestamp,
                                strength: this.assessPatternStrength(content, match)
                            });
                        });
                    }
                });
            });
            
            // Extract signal strength indicators
            const strengthMatches = content.match(this.signalStrength.strong);
            if (strengthMatches) {
                strengthMatches.forEach(match => extracted.signalStrength.add('strong'));
            }
            
            const moderateMatches = content.match(this.signalStrength.moderate);
            if (moderateMatches) {
                moderateMatches.forEach(match => extracted.signalStrength.add('moderate'));
            }
            
            const weakMatches = content.match(this.signalStrength.weak);
            if (weakMatches) {
                weakMatches.forEach(match => extracted.signalStrength.add('weak'));
            }
        });
        
        // Process and clean extracted patterns
        return this.processExtractedPatterns(extracted);
    }
    
    /**
     * Calculate trading context relevance score
     * @param {Object} extracted - Extracted patterns
     * @returns {Object} - Trading relevance analysis
     */
    calculateTradingRelevance(extracted) {
        let relevanceScore = 0;
        let totalPatterns = 0;
        const categoryScores = {};
        
        // Score each pattern category
        Object.keys(this.tradingPatterns).forEach(category => {
            if (extracted[category]) {
                let categoryScore = 0;
                let categoryPatterns = 0;
                
                Object.keys(extracted[category]).forEach(patternType => {
                    const patterns = extracted[category][patternType];
                    if (patterns && patterns.length > 0) {
                        categoryScore += patterns.length * this.getPatternWeight(category, patternType);
                        categoryPatterns += patterns.length;
                    }
                });
                
                categoryScores[category] = {
                    score: categoryScore,
                    patternCount: categoryPatterns,
                    weight: this.getCategoryWeight(category)
                };
                
                relevanceScore += categoryScore;
                totalPatterns += categoryPatterns;
            }
        });
        
        // Normalize score to 0-100 range
        const normalizedScore = Math.min(100, Math.round((relevanceScore / Math.max(totalPatterns, 1)) * 20));
        
        return {
            score: normalizedScore,
            categoryScores,
            totalPatterns,
            relevance: this.getRelevanceLevel(normalizedScore)
        };
    }
    
    /**
     * Calculate signal strength based on extracted patterns
     * @param {Object} extracted - Extracted patterns
     * @returns {Object} - Signal strength analysis
     */
    calculateSignalStrength(extracted) {
        const strengthCounts = {
            strong: 0,
            moderate: 0,
            weak: 0
        };
        
        // Count signal strength indicators
        extracted.signalStrength.forEach(strength => {
            strengthCounts[strength]++;
        });
        
        // Analyze pattern strength
        let patternStrength = 0;
        let totalPatterns = 0;
        
        Object.keys(extracted).forEach(category => {
            if (category !== 'signalStrength' && category !== 'tickers' && extracted[category]) {
                Object.keys(extracted[category]).forEach(patternType => {
                    const patterns = extracted[category][patternType];
                    if (patterns && patterns.length > 0) {
                        patterns.forEach(pattern => {
                            patternStrength += pattern.strength || 1;
                            totalPatterns++;
                        });
                    }
                });
            }
        });
        
        const averagePatternStrength = totalPatterns > 0 ? patternStrength / totalPatterns : 0;
        
        return {
            strengthCounts,
            patternStrength: averagePatternStrength,
            overallStrength: this.calculateOverallSignalStrength(strengthCounts, averagePatternStrength),
            confidence: this.calculateSignalConfidence(strengthCounts, totalPatterns)
        };
    }
    
    /**
     * Analyze pattern trends over time
     * @param {Object} extracted - Extracted patterns
     * @returns {Object} - Pattern trend analysis
     */
    analyzePatternTrends(extracted) {
        const trends = {};
        const now = Date.now();
        
        Object.keys(extracted).forEach(category => {
            if (category !== 'tickers' && category !== 'signalStrength' && extracted[category]) {
                trends[category] = {};
                
                Object.keys(extracted[category]).forEach(patternType => {
                    const patterns = extracted[category][patternType];
                    if (patterns && patterns.length > 0) {
                        // Group patterns by time periods
                        const timeGroups = {
                            recent: patterns.filter(p => now - p.timestamp < constants.TIME.ONE_HOUR),
                            recentDay: patterns.filter(p => now - p.timestamp < constants.TIME.ONE_DAY),
                            week: patterns.filter(p => now - p.timestamp < constants.TIME.ONE_DAY * 7)
                        };
                        
                        trends[category][patternType] = {
                            frequency: patterns.length,
                            timeDistribution: timeGroups,
                            trend: this.calculatePatternTrend(timeGroups),
                            momentum: this.calculatePatternMomentum(timeGroups)
                        };
                    }
                });
            }
        });
        
        return trends;
    }
    
    /**
     * Analyze market context from patterns
     * @param {Object} extracted - Extracted patterns
     * @returns {Object} - Market context analysis
     */
    analyzeMarketContext(extracted) {
        const marketContext = {
            volatility: this.assessMarketVolatility(extracted),
            trend: this.assessMarketTrend(extracted),
            sentiment: this.assessMarketSentiment(extracted),
            activity: this.assessMarketActivity(extracted),
            risk: this.assessMarketRisk(extracted)
        };
        
        return marketContext;
    }
    
    /**
     * Calculate trading information density
     * @param {Object} extracted - Extracted patterns
     * @returns {number} - Information density score
     */
    calculateTradingInformationDensity(extracted) {
        let totalPatterns = 0;
        let weightedPatterns = 0;
        
        Object.keys(extracted).forEach(category => {
            if (category !== 'tickers' && category !== 'signalStrength' && extracted[category]) {
                Object.keys(extracted[category]).forEach(patternType => {
                    const patterns = extracted[category][patternType];
                    if (patterns && patterns.length > 0) {
                        totalPatterns += patterns.length;
                        weightedPatterns += patterns.length * this.getPatternWeight(category, patternType);
                    }
                });
            }
        });
        
        return totalPatterns > 0 ? weightedPatterns / totalPatterns : 0;
    }
    
    /**
     * Calculate pattern coherence
     * @param {Object} extracted - Extracted patterns
     * @returns {number} - Pattern coherence score
     */
    calculatePatternCoherence(extracted) {
        // Analyze how well patterns align with each other
        let coherenceScore = 0;
        let coherenceChecks = 0;
        
        // Check sentiment coherence
        if (extracted.sentiment) {
            const sentimentPatterns = Object.values(extracted.sentiment).flat();
            if (sentimentPatterns.length > 1) {
                const sentimentCoherence = this.calculateSentimentCoherence(sentimentPatterns);
                coherenceScore += sentimentCoherence;
                coherenceChecks++;
            }
        }
        
        // Check technical pattern coherence
        if (extracted.technical) {
            const technicalPatterns = Object.values(extracted.technical).flat();
            if (technicalPatterns.length > 1) {
                const technicalCoherence = this.calculateTechnicalCoherence(technicalPatterns);
                coherenceScore += technicalCoherence;
                coherenceChecks++;
            }
        }
        
        return coherenceChecks > 0 ? coherenceScore / coherenceChecks : 0;
    }
    
    /**
     * Assess signal quality
     * @param {Object} extracted - Extracted patterns
     * @returns {Object} - Signal quality assessment
     */
    assessSignalQuality(extracted) {
        const quality = {
            reliability: this.calculateSignalReliability(extracted),
            consistency: this.calculateSignalConsistency(extracted),
            strength: this.calculateSignalStrength(extracted),
            clarity: this.calculateSignalClarity(extracted)
        };
        
        quality.overall = (quality.reliability + quality.consistency + quality.strength + quality.clarity) / 4;
        
        return quality;
    }
    
    // Helper methods
    getPatternWeight(category, patternType) {
        const weights = {
            priceAction: { breakout: 3, reversal: 3, consolidation: 2, momentum: 2 },
            technical: { indicators: 2, patterns: 3, levels: 2, signals: 3 },
            marketStructure: { trend: 3, cycle: 2, volatility: 2, correlation: 1 },
            strategy: { entry: 3, exit: 3, risk: 2, timing: 2 },
            fundamental: { earnings: 3, valuation: 2, growth: 2, news: 1 },
            sentiment: { bullish: 2, bearish: 2, neutral: 1, extreme: 3 },
            timeframes: { short: 1, medium: 2, long: 2, events: 3 }
        };
        
        return weights[category]?.[patternType] || 1;
    }
    
    getCategoryWeight(category) {
        const categoryWeights = {
            priceAction: 3,
            technical: 3,
            marketStructure: 2,
            strategy: 3,
            fundamental: 2,
            sentiment: 2,
            timeframes: 1
        };
        
        return categoryWeights[category] || 1;
    }
    
    getRelevanceLevel(score) {
        if (score >= 80) return 'very_high';
        if (score >= 60) return 'high';
        if (score >= 40) return 'medium';
        if (score >= 20) return 'low';
        return 'very_low';
    }
    
    // Memory optimization methods
    getMemoryUsage() {
        return {
            patternHistorySize: this.patternHistory.size,
            contextCacheSize: this.contextCache.size,
            memoryLimit: this.memorySettings.maxPatterns,
            lastCleanup: this.memorySettings.lastCleanup
        };
    }
    
    cleanupOldPatterns() {
        const now = Date.now();
        if (now - this.memorySettings.lastCleanup < this.memorySettings.cleanupInterval) {
            return;
        }
        
        // Cleanup old patterns
        for (const [key, value] of this.patternHistory.entries()) {
            if (now - value.timestamp > constants.TIME.ONE_HOUR) {
                this.patternHistory.delete(key);
            }
        }
        
        // Cleanup old context cache
        for (const [key, value] of this.contextCache.entries()) {
            if (now - value.timestamp > constants.TIME.THIRTY_MINUTES) {
                this.contextCache.delete(key);
            }
        }
        
        this.memorySettings.lastCleanup = now;
    }
    
    cacheAnalysisResult(analysis) {
        const cacheKey = `analysis_${Date.now()}`;
        this.contextCache.set(cacheKey, {
            ...analysis,
            timestamp: Date.now()
        });
        
        // Limit cache size
        if (this.contextCache.size > this.memorySettings.maxContextSize) {
            const oldestKey = this.contextCache.keys().next().value;
            this.contextCache.delete(oldestKey);
        }
    }
    
    getEmptyContext() {
        return {
            tickers: [],
            tradingRelevance: { score: 0, relevance: 'very_low' },
            signalQuality: { overall: 0 },
            patternTrends: {},
            marketContext: {},
            memoryUsage: this.getMemoryUsage(),
            analysisTimestamp: new Date().toISOString()
        };
    }
    
    getRecentMessages(messages, lookback) {
        const cutoff = Date.now() - (lookback * constants.TIME.ONE_MINUTE);
        return messages.filter(m => {
            const timestamp = m.timestamp || m.createdTimestamp || Date.now();
            return timestamp > cutoff;
        });
    }
    
    extractTickers(content, tickers) {
        // Enhanced ticker extraction with validation
        const tickerPatterns = [
            /\$([A-Z]{1,6})\b/g,
            /\b([A-Z]{2,5})\/([A-Z]{2,5})\b/g,
            /\b([A-Z]{1,5})\s+(?:stock|shares|calls|puts|options)\b/gi
        ];
        
        tickerPatterns.forEach(pattern => {
            const matches = content.match(pattern);
            if (matches) {
                matches.forEach(match => {
                    const ticker = this.cleanTicker(match);
                    if (ticker && this.isValidTicker(ticker)) {
                        tickers.add(ticker);
                    }
                });
            }
        });
    }
    
    cleanTicker(ticker) {
        return ticker.replace(/[^A-Z]/gi, '').toUpperCase();
    }
    
    isValidTicker(ticker) {
        // Basic validation - could be enhanced with actual market data
        return ticker.length >= 1 && ticker.length <= 6 && /^[A-Z]+$/.test(ticker);
    }
    
    extractPatternContext(content, pattern) {
        // Extract context around the pattern
        const index = content.toLowerCase().indexOf(pattern.toLowerCase());
        if (index === -1) return '';
        
        const start = Math.max(0, index - 50);
        const end = Math.min(content.length, index + pattern.length + 50);
        return content.substring(start, end).trim();
    }
    
    assessPatternStrength(content, pattern) {
        // Assess the strength of a pattern based on context
        let strength = 1;
        
        // Check for strong language
        if (content.match(/\b(?:very|extremely|highly|strongly|definitely)\b/gi)) {
            strength += 2;
        }
        
        // Check for technical confirmation
        if (content.match(/\b(?:confirmed|validated|proven|established)\b/gi)) {
            strength += 1;
        }
        
        // Check for risk management
        if (content.match(/\b(?:stop.?loss|risk.?management|position.?sizing)\b/gi)) {
            strength += 1;
        }
        
        return Math.min(5, strength);
    }
    
    processExtractedPatterns(extracted) {
        // Convert sets to arrays and clean up
        const processed = {};
        
        Object.keys(extracted).forEach(key => {
            if (extracted[key] instanceof Set) {
                processed[key] = Array.from(extracted[key]);
            } else if (typeof extracted[key] === 'object' && extracted[key] !== null) {
                processed[key] = {};
                Object.keys(extracted[key]).forEach(subKey => {
                    if (Array.isArray(extracted[key][subKey])) {
                        processed[key][subKey] = extracted[key][subKey];
                    }
                });
            } else {
                processed[key] = extracted[key];
            }
        });
        
        return processed;
    }
    
    // Additional helper methods would be implemented here...
    calculateOverallSignalStrength(strengthCounts, patternStrength) {
        // Implementation for calculating overall signal strength
        return Math.min(100, (strengthCounts.strong * 3 + strengthCounts.moderate * 2 + patternStrength * 10));
    }
    
    calculateSignalConfidence(strengthCounts, totalPatterns) {
        // Implementation for calculating signal confidence
        return totalPatterns > 0 ? Math.min(100, (strengthCounts.strong / totalPatterns) * 100) : 0;
    }
    
    calculatePatternTrend(timeGroups) {
        // Implementation for calculating pattern trends
        return 'stable'; // Placeholder
    }
    
    calculatePatternMomentum(timeGroups) {
        // Implementation for calculating pattern momentum
        return 'neutral'; // Placeholder
    }
    
    calculateSentimentCoherence(sentimentPatterns) {
        // Implementation for calculating sentiment coherence
        return 0.7; // Placeholder
    }
    
    calculateTechnicalCoherence(technicalPatterns) {
        // Implementation for calculating technical coherence
        return 0.8; // Placeholder
    }
    
    assessMarketVolatility(extracted) {
        // Implementation for assessing market volatility
        return 'medium'; // Placeholder
    }
    
    assessMarketTrend(extracted) {
        // Implementation for assessing market trend
        return 'neutral'; // Placeholder
    }
    
    assessMarketSentiment(extracted) {
        // Implementation for assessing market sentiment
        return 'neutral'; // Placeholder
    }
    
    assessMarketActivity(extracted) {
        // Implementation for assessing market activity
        return 'medium'; // Placeholder
    }
    
    assessMarketRisk(extracted) {
        // Implementation for assessing market risk
        return 'medium'; // Placeholder
    }
}

module.exports = EnhancedContextAnalyzer;
