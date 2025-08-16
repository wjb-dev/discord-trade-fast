// src/ai/ResponseProcessor.js
// Standardized AI response processing for trading insights

const logger = require('../core/Logger');
const constants = require('../config/constants');

/**
 * Standardized response processor for AI trading insights
 * Ensures consistent, trader-friendly responses with quality indicators
 */
class ResponseProcessor {
    constructor() {
        this.responseFormats = {
            brief: {
                maxLength: 800,
                includeConfidence: true,
                includeDataFreshness: true,
                includeActionableInsights: true
            },
            detailed: {
                maxLength: 2000,
                includeConfidence: true,
                includeDataFreshness: true,
                includeActionableInsights: true,
                includeRiskFactors: true,
                includeAlternativeViews: true
            },
            expanded: {
                maxLength: 3000,
                includeConfidence: true,
                includeDataFreshness: true,
                includeActionableInsights: true,
                includeRiskFactors: true,
                includeAlternativeViews: true,
                includeHistoricalContext: true
            }
        };

        this.errorTemplates = {
            marketDataUnavailable: {
                message: "Market data is currently unavailable. This could be due to market hours, service maintenance, or connectivity issues.",
                suggestion: "Try again in a few minutes, or ask about a different stock that might have available data.",
                severity: "medium"
            },
            analysisFailed: {
                message: "I couldn't complete the analysis you requested. This might be due to insufficient data or a temporary processing issue.",
                suggestion: "Try rephrasing your question or ask about a more specific aspect of the stock/market.",
                severity: "low"
            },
            toolUnavailable: {
                message: "One of the analysis tools I need is currently unavailable.",
                suggestion: "I can still provide general insights based on available information. Would you like me to proceed with what I have?",
                severity: "medium"
            },
            rateLimited: {
                message: "I'm processing too many requests right now. Please wait a moment before asking another question.",
                suggestion: "Your question is queued and will be processed shortly.",
                severity: "low"
            },
            generic: {
                message: "Something went wrong while processing your request.",
                suggestion: "Please try again, or rephrase your question if the issue persists.",
                severity: "low"
            }
        };
    }

    /**
     * Process and standardize AI response
     * @param {Object} rawResponse - Raw AI response
     * @param {string} responseType - Type of response (brief/detailed/expanded)
     * @param {Object} context - Request context
     * @param {Object} metadata - Response metadata
     * @returns {Object} - Standardized response
     */
    processResponse(rawResponse, responseType = 'brief', context = {}, metadata = {}) {
        try {
            const format = this.responseFormats[responseType] || this.responseFormats.brief;
            
            // Extract content and ensure it's a string
            let content = this.extractContent(rawResponse);
            
            // Apply length optimization
            content = this.optimizeResponseLength(content, format.maxLength, responseType);
            
            // Build standardized response
            const standardizedResponse = {
                success: true,
                content: content,
                type: responseType,
                timestamp: new Date().toISOString(),
                latency: metadata.latency || 0,
                quality: this.generateQualityIndicators(content, metadata, context),
                metadata: this.buildMetadata(metadata, context),
                expandable: this.shouldBeExpandable(content, responseType, context)
            };

            // Add response-specific features
            if (format.includeConfidence) {
                standardizedResponse.confidence = this.calculateConfidence(content, metadata);
            }

            if (format.includeDataFreshness) {
                standardizedResponse.dataFreshness = this.calculateDataFreshness(metadata);
            }

            if (format.includeActionableInsights) {
                standardizedResponse.actionableInsights = this.extractActionableInsights(content);
            }

            if (format.includeRiskFactors) {
                standardizedResponse.riskFactors = this.extractRiskFactors(content);
            }

            if (format.includeAlternativeViews) {
                standardizedResponse.alternativeViews = this.extractAlternativeViews(content);
            }

            if (format.includeHistoricalContext) {
                standardizedResponse.historicalContext = this.extractHistoricalContext(content);
            }

            return standardizedResponse;

        } catch (error) {
            logger.error('Response processing failed:', error);
            return this.createErrorResponse('analysisFailed', context, metadata);
        }
    }

    /**
     * Create standardized error response
     * @param {string} errorType - Type of error
     * @param {Object} context - Request context
     * @param {Object} metadata - Response metadata
     * @returns {Object} - Standardized error response
     */
    createErrorResponse(errorType, context = {}, metadata = {}) {
        const template = this.errorTemplates[errorType] || this.errorTemplates.generic;
        
        const errorResponse = {
            success: false,
            error: {
                type: errorType,
                message: template.message,
                suggestion: template.suggestion,
                severity: template.severity
            },
            timestamp: new Date().toISOString(),
            latency: metadata.latency || 0,
            context: this.sanitizeContext(context),
            metadata: this.buildMetadata(metadata, context)
        };

        // Add trader-specific guidance for certain error types
        if (errorType === 'marketDataUnavailable') {
            errorResponse.traderGuidance = {
                marketHours: this.getMarketHoursInfo(),
                alternativeData: this.suggestAlternativeData(context)
            };
        }

        return errorResponse;
    }

    /**
     * Extract content from various response formats
     * @param {Object} rawResponse - Raw response object
     * @returns {string} - Extracted content
     */
    extractContent(rawResponse) {
        if (!rawResponse) return 'No response received';
        
        if (typeof rawResponse === 'string') return rawResponse;
        
        if (rawResponse.content) return rawResponse.content;
        
        if (rawResponse.text) return rawResponse.text;
        
        if (rawResponse.message) return rawResponse.message;
        
        if (rawResponse.result) return rawResponse.result;
        
        // Try to stringify the response
        try {
            return JSON.stringify(rawResponse);
        } catch {
            return 'Response format not recognized';
        }
    }

    /**
     * Optimize response length for trading insights
     * @param {string} content - Original content
     * @param {number} maxLength - Maximum allowed length
     * @param {string} responseType - Type of response
     * @returns {string} - Optimized content
     */
    optimizeResponseLength(content, maxLength, responseType) {
        if (!content || content.length <= maxLength) return content;

        // For trading insights, prioritize key information
        const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0);
        
        if (responseType === 'brief') {
            // Keep first few sentences that contain key insights
            const keySentences = sentences.slice(0, 3);
            return keySentences.join('. ') + '.';
        }

        if (responseType === 'detailed') {
            // Keep more content but truncate intelligently
            const keySentences = sentences.slice(0, 6);
            return keySentences.join('. ') + '.';
        }

        // For expanded responses, try to preserve more content
        const keySentences = sentences.slice(0, 8);
        return keySentences.join('. ') + '.';
    }

    /**
     * Generate quality indicators for the response
     * @param {string} content - Response content
     * @param {Object} metadata - Response metadata
     * @param {Object} context - Request context
     * @returns {Object} - Quality indicators
     */
    generateQualityIndicators(content, metadata, context) {
        const indicators = {
            completeness: this.assessCompleteness(content, context),
            relevance: this.assessRelevance(content, context),
            timeliness: this.assessTimeliness(metadata),
            dataQuality: this.assessDataQuality(metadata),
            confidence: this.calculateConfidence(content, metadata)
        };

        // Calculate overall quality score
        const scores = Object.values(indicators).filter(v => typeof v === 'number');
        indicators.overallScore = scores.length > 0 ? 
            Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

        return indicators;
    }

    /**
     * Assess response completeness
     * @param {string} content - Response content
     * @param {Object} context - Request context
     * @returns {number} - Completeness score (0-100)
     */
    assessCompleteness(content, context) {
        if (!content) return 0;

        let score = 0;
        const query = context.query || '';
        const queryLower = query.toLowerCase();

        // Check for key trading elements
        if (content.includes('price') || content.includes('$')) score += 20;
        if (content.includes('trend') || content.includes('direction')) score += 20;
        if (content.includes('risk') || content.includes('volatility')) score += 20;
        if (content.includes('support') || content.includes('resistance')) score += 20;
        if (content.includes('recommendation') || content.includes('insight')) score += 20;

        // Check if response addresses the specific query
        if (queryLower.includes('price') && content.includes('price')) score += 10;
        if (queryLower.includes('trend') && content.includes('trend')) score += 10;
        if (queryLower.includes('risk') && content.includes('risk')) score += 10;

        return Math.min(100, score);
    }

    /**
     * Assess response relevance
     * @param {string} content - Response content
     * @param {Object} context - Request context
     * @returns {number} - Relevance score (0-100)
     */
    assessRelevance(content, context) {
        if (!content || !context.query) return 0;

        const query = context.query.toLowerCase();
        const contentLower = content.toLowerCase();
        
        // Check for query keywords in response
        const queryWords = query.split(/\s+/).filter(word => word.length > 2);
        const matchedWords = queryWords.filter(word => contentLower.includes(word));
        
        return Math.round((matchedWords.length / queryWords.length) * 100);
    }

    /**
     * Assess response timeliness
     * @param {Object} metadata - Response metadata
     * @returns {number} - Timeliness score (0-100)
     */
    assessTimeliness(metadata) {
        if (!metadata.timestamp) return 50;

        const responseTime = new Date(metadata.timestamp);
        const now = new Date();
        const ageMinutes = (now - responseTime) / (1000 * 60);

        if (ageMinutes < 1) return 100;
        if (ageMinutes < 5) return 90;
        if (ageMinutes < 15) return 80;
        if (ageMinutes < 30) return 70;
        if (ageMinutes < 60) return 60;
        return 50;
    }

    /**
     * Assess data quality
     * @param {Object} metadata - Response metadata
     * @returns {number} - Data quality score (0-100)
     */
    assessDataQuality(metadata) {
        let score = 50;

        // Check data sources
        if (metadata.dataSources && metadata.dataSources.length > 0) score += 20;
        if (metadata.dataFreshness && metadata.dataFreshness === 'real-time') score += 15;
        if (metadata.dataReliability && metadata.dataReliability > 0.8) score += 15;

        return Math.min(100, score);
    }

    /**
     * Calculate confidence score
     * @param {string} content - Response content
     * @param {Object} metadata - Response metadata
     * @returns {number} - Confidence score (0-100)
     */
    calculateConfidence(content, metadata) {
        if (!content) return 0;

        let score = 50;

        // Check for confidence indicators in content
        if (content.includes('high confidence') || content.includes('strong signal')) score += 20;
        if (content.includes('moderate confidence') || content.includes('mixed signals')) score += 10;
        if (content.includes('low confidence') || content.includes('uncertain')) score -= 20;

        // Check metadata confidence
        if (metadata.confidence) score = Math.max(0, Math.min(100, metadata.confidence));

        return Math.min(100, Math.max(0, score));
    }

    /**
     * Calculate data freshness
     * @param {Object} metadata - Response metadata
     * @returns {string} - Data freshness indicator
     */
    calculateDataFreshness(metadata) {
        if (!metadata.dataTimestamp) return 'unknown';

        const dataTime = new Date(metadata.dataTimestamp);
        const now = new Date();
        const ageMinutes = (now - dataTime) / (1000 * 60);

        if (ageMinutes < 1) return 'real-time';
        if (ageMinutes < 5) return 'very recent';
        if (ageMinutes < 15) return 'recent';
        if (ageMinutes < 60) return 'recent';
        if (ageMinutes < 1440) return 'daily';
        return 'stale';
    }

    /**
     * Extract actionable insights from response
     * @param {string} content - Response content
     * @returns {Array} - Array of actionable insights
     */
    extractActionableInsights(content) {
        if (!content) return [];

        const insights = [];
        const contentLower = content.toLowerCase();

        // Look for actionable language
        if (contentLower.includes('buy') || contentLower.includes('long')) {
            insights.push('Consider long position');
        }
        if (contentLower.includes('sell') || contentLower.includes('short')) {
            insights.push('Consider short position');
        }
        if (contentLower.includes('hold') || contentLower.includes('wait')) {
            insights.push('Maintain current position');
        }
        if (contentLower.includes('stop loss') || contentLower.includes('exit')) {
            insights.push('Set stop loss or exit criteria');
        }
        if (contentLower.includes('entry') || contentLower.includes('price target')) {
            insights.push('Identify entry and exit points');
        }

        return insights;
    }

    /**
     * Extract risk factors from response
     * @param {string} content - Response content
     * @returns {Array} - Array of risk factors
     */
    extractRiskFactors(content) {
        if (!content) return [];

        const risks = [];
        const contentLower = content.toLowerCase();

        // Look for risk-related language
        if (contentLower.includes('volatility') || contentLower.includes('volatile')) {
            risks.push('High volatility expected');
        }
        if (contentLower.includes('uncertainty') || contentLower.includes('unclear')) {
            risks.push('Market uncertainty');
        }
        if (contentLower.includes('correction') || contentLower.includes('decline')) {
            risks.push('Potential market correction');
        }
        if (contentLower.includes('earnings') || contentLower.includes('report')) {
            risks.push('Earnings report risk');
        }

        return risks;
    }

    /**
     * Extract alternative views from response
     * @param {string} content - Response content
     * @returns {Array} - Array of alternative views
     */
    extractAlternativeViews(content) {
        if (!content) return [];

        const alternatives = [];
        const contentLower = content.toLowerCase();

        // Look for alternative language
        if (contentLower.includes('however') || contentLower.includes('but')) {
            alternatives.push('Counter-arguments present');
        }
        if (contentLower.includes('alternative') || contentLower.includes('different')) {
            alternatives.push('Alternative perspectives offered');
        }
        if (contentLower.includes('risk') || contentLower.includes('caution')) {
            alternatives.push('Risk considerations noted');
        }

        return alternatives;
    }

    /**
     * Extract historical context from response
     * @param {string} content - Response content
     * @returns {Array} - Array of historical context
     */
    extractHistoricalContext(content) {
        if (!content) return [];

        const context = [];
        const contentLower = content.toLowerCase();

        // Look for historical references
        if (contentLower.includes('historical') || contentLower.includes('past')) {
            context.push('Historical data referenced');
        }
        if (contentLower.includes('trend') || contentLower.includes('pattern')) {
            context.push('Trend analysis included');
        }
        if (contentLower.includes('similar') || contentLower.includes('precedent')) {
            context.push('Similar situations analyzed');
        }

        return context;
    }

    /**
     * Determine if response should be expandable
     * @param {string} content - Response content
     * @param {string} responseType - Response type
     * @param {Object} context - Request context
     * @returns {boolean} - Whether response should be expandable
     */
    shouldBeExpandable(content, responseType, context) {
        // Brief responses are always expandable
        if (responseType === 'brief') return true;
        
        // Detailed responses are expandable if they're short
        if (responseType === 'detailed' && content.length < 1000) return true;
        
        // Check if user requested expansion
        if (context.query && context.query.toLowerCase().includes('expand')) return true;
        
        // Check if response seems incomplete
        if (content.length < 500) return true;
        
        return false;
    }

    /**
     * Build metadata object
     * @param {Object} metadata - Raw metadata
     * @param {Object} context - Request context
     * @returns {Object} - Built metadata
     */
    buildMetadata(metadata, context) {
        return {
            timestamp: metadata.timestamp || new Date().toISOString(),
            dataTimestamp: metadata.dataTimestamp || metadata.timestamp,
            toolsUsed: metadata.toolsUsed || [],
            dataSources: metadata.dataSources || [],
            dataReliability: metadata.dataReliability || 0.8,
            processingTime: metadata.latency || 0,
            queryComplexity: this.assessQueryComplexity(context.query),
            marketContext: this.extractMarketContext(context),
            ...metadata
        };
    }

    /**
     * Assess query complexity
     * @param {string} query - User query
     * @returns {string} - Complexity level
     */
    assessQueryComplexity(query) {
        if (!query) return 'unknown';
        
        const wordCount = query.split(/\s+/).length;
        const hasTickers = /\$[A-Z]{2,5}|\b[A-Z]{2,5}\b/.test(query);
        const hasTechnicalTerms = /support|resistance|trend|volume|momentum|rsi|macd/i.test(query);
        
        if (wordCount > 20 || (hasTickers && hasTechnicalTerms)) return 'high';
        if (wordCount > 10 || hasTickers || hasTechnicalTerms) return 'medium';
        return 'low';
    }

    /**
     * Extract market context
     * @param {Object} context - Request context
     * @returns {Object} - Market context
     */
    extractMarketContext(context) {
        return {
            tickers: context.tickers || [],
            marketHours: this.getMarketHoursInfo(),
            session: this.getMarketSession(),
            volatility: context.volatility || 'unknown'
        };
    }

    /**
     * Get market hours information
     * @returns {Object} - Market hours info
     */
    getMarketHoursInfo() {
        const now = new Date();
        const hour = now.getHours();
        const day = now.getDay();
        
        // Simplified market hours (9:30 AM - 4:00 PM ET, Monday-Friday)
        const isMarketOpen = day >= 1 && day <= 5 && hour >= 9 && hour < 16;
        
        return {
            isOpen: isMarketOpen,
            nextOpen: this.getNextMarketOpen(now),
            timeUntilOpen: this.getTimeUntilMarketOpen(now)
        };
    }

    /**
     * Get market session
     * @returns {string} - Market session
     */
    getMarketSession() {
        const now = new Date();
        const hour = now.getHours();
        
        if (hour < 9) return 'pre-market';
        if (hour >= 9 && hour < 16) return 'regular';
        if (hour >= 16 && hour < 20) return 'after-hours';
        return 'closed';
    }

    /**
     * Get next market open
     * @param {Date} now - Current time
     * @returns {Date} - Next market open
     */
    getNextMarketOpen(now) {
        const next = new Date(now);
        next.setHours(9, 30, 0, 0);
        
        if (now.getDay() === 5) { // Friday
            next.setDate(next.getDate() + 3); // Monday
        } else if (now.getDay() === 6) { // Saturday
            next.setDate(next.getDate() + 2); // Monday
        } else if (now.getDay() === 0) { // Sunday
            next.setDate(next.getDate() + 1); // Monday
        } else if (now.getHours() >= 16) { // After market hours
            next.setDate(next.getDate() + 1);
        }
        
        return next;
    }

    /**
     * Get time until market open
     * @param {Date} now - Current time
     * @returns {string} - Time until open
     */
    getTimeUntilMarketOpen(now) {
        const nextOpen = this.getNextMarketOpen(now);
        const diff = nextOpen - now;
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        
        if (hours > 0) return `${hours}h ${minutes}m`;
        return `${minutes}m`;
    }

    /**
     * Suggest alternative data sources
     * @param {Object} context - Request context
     * @returns {Array} - Alternative data suggestions
     */
    suggestAlternativeData(context) {
        const suggestions = [];
        
        if (context.tickers && context.tickers.length > 0) {
            suggestions.push('Try asking about related stocks or ETFs');
            suggestions.push('Consider broader market context');
        }
        
        suggestions.push('Check market hours and try again during trading');
        suggestions.push('Ask for general market insights instead');
        
        return suggestions;
    }

    /**
     * Sanitize context for error responses
     * @param {Object} context - Original context
     * @returns {Object} - Sanitized context
     */
    sanitizeContext(context) {
        return {
            hasTickers: !!(context.tickers && context.tickers.length > 0),
            queryType: this.classifyQueryType(context.query),
            marketContext: this.extractMarketContext(context),
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Classify query type
     * @param {string} query - User query
     * @returns {string} - Query type
     */
    classifyQueryType(query) {
        if (!query) return 'unknown';
        
        const queryLower = query.toLowerCase();
        
        if (queryLower.includes('price') || queryLower.includes('$')) return 'price';
        if (queryLower.includes('trend') || queryLower.includes('direction')) return 'trend';
        if (queryLower.includes('risk') || queryLower.includes('volatility')) return 'risk';
        if (queryLower.includes('support') || queryLower.includes('resistance')) return 'technical';
        if (queryLower.includes('earnings') || queryLower.includes('fundamental')) return 'fundamental';
        
        return 'general';
    }
}

module.exports = ResponseProcessor;
