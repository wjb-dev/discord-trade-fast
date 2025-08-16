// src/ai/ErrorHandler.js
// Standardized error handling for AI trading tools

const logger = require('../core/Logger');
const constants = require('../config/constants');

/**
 * Standardized error handler for AI trading tools
 * Provides consistent, trader-friendly error messages and recovery suggestions
 */
class ErrorHandler {
    constructor() {
        this.errorCategories = {
            marketData: ['marketDataUnavailable', 'dataStale', 'serviceUnavailable'],
            analysis: ['analysisFailed', 'insufficientData', 'processingError'],
            tools: ['toolUnavailable', 'toolError', 'integrationError'],
            rateLimit: ['rateLimited', 'tooManyRequests', 'quotaExceeded'],
            network: ['timeout', 'connectionError', 'networkError'],
            validation: ['invalidInput', 'malformedQuery', 'unsupportedRequest']
        };

        this.recoveryStrategies = {
            marketDataUnavailable: {
                immediate: 'Check if markets are open and try again',
                alternative: 'Ask for general market insights or technical analysis',
                longTerm: 'Consider market hours and try during trading sessions'
            },
            analysisFailed: {
                immediate: 'Rephrase your question with more specific details',
                alternative: 'Ask about a different aspect of the stock or market',
                longTerm: 'Break complex questions into simpler parts'
            },
            toolUnavailable: {
                immediate: 'I can still provide insights based on available information',
                alternative: 'Ask for general analysis or market commentary',
                longTerm: 'Try again in a few minutes when services are restored'
            },
            rateLimited: {
                immediate: 'Wait a moment before asking another question',
                alternative: 'Your question is queued and will be processed shortly',
                longTerm: 'Consider batching multiple questions together'
            },
            timeout: {
                immediate: 'Try asking a simpler question',
                alternative: 'Ask for a brief overview instead of detailed analysis',
                longTerm: 'Break complex requests into smaller parts'
            }
        };
    }

    /**
     * Handle and standardize errors for trading insights
     * @param {Error} error - The error that occurred
     * @param {Object} context - Request context
     * @param {Object} metadata - Request metadata
     * @returns {Object} - Standardized error response
     */
    handleError(error, context = {}, metadata = {}) {
        try {
            // Categorize the error
            const errorCategory = this.categorizeError(error);
            const errorType = this.determineErrorType(error, errorCategory);
            
            // Log the error with context
            this.logError(error, context, metadata, errorType);
            
            // Create standardized error response
            const errorResponse = this.createStandardizedError(errorType, error, context, metadata);
            
            // Add recovery suggestions
            errorResponse.recovery = this.getRecoverySuggestions(errorType, context);
            
            // Add trader-specific guidance
            errorResponse.traderGuidance = this.getTraderGuidance(errorType, context);
            
            return errorResponse;

        } catch (handlerError) {
            logger.error('Error handler failed:', handlerError);
            return this.createFallbackError(error, context, metadata);
        }
    }

    /**
     * Categorize error based on type and message
     * @param {Error} error - The error to categorize
     * @returns {string} - Error category
     */
    categorizeError(error) {
        if (!error) return 'unknown';

        const message = (error.message || '').toLowerCase();
        const stack = (error.stack || '').toLowerCase();

        // Check for specific error patterns
        if (message.includes('market') || message.includes('data') || message.includes('price')) {
            return 'marketData';
        }
        
        if (message.includes('analysis') || message.includes('processing') || message.includes('compute')) {
            return 'analysis';
        }
        
        if (message.includes('tool') || message.includes('service') || message.includes('api')) {
            return 'tools';
        }
        
        if (message.includes('rate') || message.includes('limit') || message.includes('quota')) {
            return 'rateLimit';
        }
        
        if (message.includes('timeout') || message.includes('connection') || message.includes('network')) {
            return 'network';
        }
        
        if (message.includes('invalid') || message.includes('malformed') || message.includes('unsupported')) {
            return 'validation';
        }

        // Check stack trace for additional clues
        if (stack.includes('axios') || stack.includes('fetch')) {
            return 'network';
        }
        
        if (stack.includes('tool') || stack.includes('service')) {
            return 'tools';
        }

        return 'unknown';
    }

    /**
     * Determine specific error type
     * @param {Error} error - The error
     * @param {string} category - Error category
     * @returns {string} - Specific error type
     */
    determineErrorType(error, category) {
        const message = (error.message || '').toLowerCase();
        
        switch (category) {
            case 'marketData':
                if (message.includes('unavailable') || message.includes('not found')) {
                    return 'marketDataUnavailable';
                }
                if (message.includes('stale') || message.includes('old')) {
                    return 'dataStale';
                }
                return 'serviceUnavailable';
                
            case 'analysis':
                if (message.includes('insufficient') || message.includes('not enough')) {
                    return 'insufficientData';
                }
                if (message.includes('processing') || message.includes('compute')) {
                    return 'processingError';
                }
                return 'analysisFailed';
                
            case 'tools':
                if (message.includes('unavailable') || message.includes('not available')) {
                    return 'toolUnavailable';
                }
                if (message.includes('error') || message.includes('failed')) {
                    return 'toolError';
                }
                return 'integrationError';
                
            case 'rateLimit':
                if (message.includes('rate limit') || message.includes('too many')) {
                    return 'rateLimited';
                }
                if (message.includes('quota') || message.includes('exceeded')) {
                    return 'quotaExceeded';
                }
                return 'tooManyRequests';
                
            case 'network':
                if (message.includes('timeout')) {
                    return 'timeout';
                }
                if (message.includes('connection') || message.includes('network')) {
                    return 'connectionError';
                }
                return 'networkError';
                
            case 'validation':
                if (message.includes('invalid') || message.includes('malformed')) {
                    return 'invalidInput';
                }
                if (message.includes('unsupported') || message.includes('not supported')) {
                    return 'unsupportedRequest';
                }
                return 'malformedQuery';
                
            default:
                return 'generic';
        }
    }

    /**
     * Create standardized error response
     * @param {string} errorType - Type of error
     * @param {Error} error - Original error
     * @param {Object} context - Request context
     * @param {Object} metadata - Request metadata
     * @returns {Object} - Standardized error response
     */
    createStandardizedError(errorType, error, context, metadata) {
        const baseResponse = {
            success: false,
            error: {
                type: errorType,
                message: this.getErrorMessage(errorType),
                suggestion: this.getErrorSuggestion(errorType),
                severity: this.getErrorSeverity(errorType),
                originalError: this.sanitizeError(error)
            },
            timestamp: new Date().toISOString(),
            context: this.sanitizeContext(context),
            metadata: this.buildMetadata(metadata, context)
        };

        // Add error-specific details
        if (errorType === 'marketDataUnavailable') {
            baseResponse.marketStatus = this.getMarketStatus();
        }

        if (errorType === 'rateLimited') {
            baseResponse.retryAfter = this.calculateRetryDelay(metadata);
        }

        if (errorType === 'timeout') {
            baseResponse.suggestedTimeout = this.getSuggestedTimeout(context);
        }

        return baseResponse;
    }

    /**
     * Get user-friendly error message
     * @param {string} errorType - Type of error
     * @returns {string} - Error message
     */
    getErrorMessage(errorType) {
        const messages = {
            marketDataUnavailable: "Market data is currently unavailable. This could be due to market hours, service maintenance, or connectivity issues.",
            dataStale: "The market data I have is older than ideal for making current trading decisions.",
            serviceUnavailable: "One of the market data services I rely on is temporarily unavailable.",
            insufficientData: "I don't have enough data to provide a complete analysis of your request.",
            processingError: "I encountered an issue while processing your request for trading insights.",
            toolUnavailable: "One of the analysis tools I need is currently unavailable.",
            toolError: "There was an error with one of my analysis tools.",
            integrationError: "I'm having trouble connecting to some of my data sources.",
            rateLimited: "I'm processing too many requests right now. Please wait a moment before asking another question.",
            quotaExceeded: "I've reached my limit for data requests. Please try again later.",
            tooManyRequests: "I'm getting too many requests at once. Please slow down your questions.",
            timeout: "Your request took too long to process. This might be due to complexity or system load.",
            connectionError: "I'm having trouble connecting to my data sources.",
            networkError: "There's a network issue preventing me from accessing the data I need.",
            invalidInput: "I couldn't understand your request. Please try rephrasing it.",
            malformedQuery: "Your request format isn't quite right. Please try a different approach.",
            unsupportedRequest: "I can't handle that type of request yet. Please ask about stocks, market analysis, or trading insights.",
            generic: "Something went wrong while processing your request. Please try again."
        };

        return messages[errorType] || messages.generic;
    }

    /**
     * Get helpful suggestion for error recovery
     * @param {string} errorType - Type of error
     * @returns {string} - Recovery suggestion
     */
    getErrorSuggestion(errorType) {
        const suggestions = {
            marketDataUnavailable: "Try again in a few minutes, or ask about a different stock that might have available data.",
            dataStale: "Ask for real-time data during market hours, or request general market insights.",
            serviceUnavailable: "I can still provide insights based on available information. Would you like me to proceed?",
            insufficientData: "Try asking about a more specific aspect of the stock or market.",
            processingError: "Try rephrasing your question or ask about a simpler topic.",
            toolUnavailable: "I can still provide general insights based on available information.",
            toolError: "Try asking a different type of question or try again in a moment.",
            integrationError: "I can work with the data I have available. Would you like me to proceed?",
            rateLimited: "Your question is queued and will be processed shortly.",
            quotaExceeded: "Try again in a few minutes when my quota resets.",
            tooManyRequests: "Take a moment between questions to let me catch up.",
            timeout: "Try asking a simpler question or ask for a brief overview instead.",
            connectionError: "Check your internet connection and try again.",
            networkError: "This might be a temporary issue. Try again in a few minutes.",
            invalidInput: "Be specific about what stock or market aspect you want to know about.",
            malformedQuery: "Try asking about a specific stock ticker or market topic.",
            unsupportedRequest: "I'm designed for stock analysis, market insights, and trading discussions.",
            generic: "Please try again, or rephrase your question if the issue persists."
        };

        return suggestions[errorType] || suggestions.generic;
    }

    /**
     * Get error severity level
     * @param {string} errorType - Type of error
     * @returns {string} - Severity level
     */
    getErrorSeverity(errorType) {
        const severityMap = {
            marketDataUnavailable: 'medium',
            dataStale: 'low',
            serviceUnavailable: 'medium',
            insufficientData: 'low',
            processingError: 'medium',
            toolUnavailable: 'medium',
            toolError: 'medium',
            integrationError: 'medium',
            rateLimited: 'low',
            quotaExceeded: 'low',
            tooManyRequests: 'low',
            timeout: 'medium',
            connectionError: 'medium',
            networkError: 'medium',
            invalidInput: 'low',
            malformedQuery: 'low',
            unsupportedRequest: 'low',
            generic: 'low'
        };

        return severityMap[errorType] || 'low';
    }

    /**
     * Get recovery suggestions for the error
     * @param {string} errorType - Type of error
     * @param {Object} context - Request context
     * @returns {Object} - Recovery suggestions
     */
    getRecoverySuggestions(errorType, context) {
        const strategy = this.recoveryStrategies[errorType];
        if (!strategy) return {};

        return {
            immediate: strategy.immediate,
            alternative: strategy.alternative,
            longTerm: strategy.longTerm,
            contextSpecific: this.getContextSpecificSuggestions(errorType, context)
        };
    }

    /**
     * Get trader-specific guidance for the error
     * @param {string} errorType - Type of error
     * @param {Object} context - Request context
     * @returns {Object} - Trader guidance
     */
    getTraderGuidance(errorType, context) {
        const guidance = {
            impact: this.assessTradingImpact(errorType),
            alternatives: this.suggestTradingAlternatives(errorType, context),
            timing: this.suggestTiming(errorType, context),
            risk: this.assessRiskLevel(errorType)
        };

        // Add market-specific guidance
        if (errorType === 'marketDataUnavailable') {
            guidance.marketHours = this.getMarketHoursInfo();
            guidance.alternativeData = this.suggestAlternativeDataSources(context);
        }

        return guidance;
    }

    /**
     * Assess impact on trading decisions
     * @param {string} errorType - Type of error
     * @returns {string} - Impact level
     */
    assessTradingImpact(errorType) {
        const impactMap = {
            marketDataUnavailable: 'high',
            dataStale: 'medium',
            serviceUnavailable: 'medium',
            insufficientData: 'medium',
            processingError: 'low',
            toolUnavailable: 'low',
            toolError: 'low',
            integrationError: 'low',
            rateLimited: 'none',
            quotaExceeded: 'none',
            tooManyRequests: 'none',
            timeout: 'low',
            connectionError: 'medium',
            networkError: 'medium',
            invalidInput: 'none',
            malformedQuery: 'none',
            unsupportedRequest: 'none',
            generic: 'low'
        };

        return impactMap[errorType] || 'low';
    }

    /**
     * Suggest trading alternatives
     * @param {string} errorType - Type of error
     * @param {Object} context - Request context
     * @returns {Array} - Alternative suggestions
     */
    suggestTradingAlternatives(errorType, context) {
        const alternatives = [];

        if (errorType === 'marketDataUnavailable') {
            alternatives.push('Use technical analysis based on available data');
            alternatives.push('Ask for broader market insights');
            alternatives.push('Consider related stocks or ETFs');
        }

        if (errorType === 'insufficientData') {
            alternatives.push('Ask for general market commentary');
            alternatives.push('Request technical analysis of available data');
            alternatives.push('Focus on broader market trends');
        }

        if (errorType === 'processingError') {
            alternatives.push('Ask a simpler question');
            alternatives.push('Request a brief overview');
            alternatives.push('Try a different analysis approach');
        }

        return alternatives;
    }

    /**
     * Suggest timing for retry
     * @param {string} errorType - Type of error
     * @param {Object} context - Request context
     * @returns {Object} - Timing suggestions
     */
    suggestTiming(errorType, context) {
        const timing = {
            immediate: false,
            shortTerm: '1-5 minutes',
            longTerm: '15-30 minutes',
            marketDependent: false
        };

        if (errorType === 'rateLimited') {
            timing.immediate = false;
            timing.shortTerm = '30 seconds';
            timing.longTerm = '2-3 minutes';
        }

        if (errorType === 'marketDataUnavailable') {
            timing.marketDependent = true;
            timing.shortTerm = 'Check market hours';
            timing.longTerm = 'Wait for market open';
        }

        if (errorType === 'timeout') {
            timing.immediate = true;
            timing.shortTerm = '1 minute';
            timing.longTerm = '5 minutes';
        }

        return timing;
    }

    /**
     * Assess risk level of the error
     * @param {string} errorType - Type of error
     * @returns {string} - Risk level
     */
    assessRiskLevel(errorType) {
        const riskMap = {
            marketDataUnavailable: 'medium',
            dataStale: 'low',
            serviceUnavailable: 'low',
            insufficientData: 'low',
            processingError: 'low',
            toolUnavailable: 'low',
            toolError: 'low',
            integrationError: 'low',
            rateLimited: 'none',
            quotaExceeded: 'none',
            tooManyRequests: 'none',
            timeout: 'low',
            connectionError: 'low',
            networkError: 'low',
            invalidInput: 'none',
            malformedQuery: 'none',
            unsupportedRequest: 'none',
            generic: 'low'
        };

        return riskMap[errorType] || 'low';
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
            timeUntilOpen: this.getTimeUntilMarketOpen(now),
            currentSession: this.getCurrentMarketSession(now)
        };
    }

    /**
     * Get current market session
     * @param {Date} now - Current time
     * @returns {string} - Market session
     */
    getCurrentMarketSession(now) {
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
     * Get market status
     * @returns {Object} - Market status
     */
    getMarketStatus() {
        const marketHours = this.getMarketHoursInfo();
        
        return {
            ...marketHours,
            status: marketHours.isOpen ? 'open' : 'closed',
            message: marketHours.isOpen ? 
                'Markets are currently open' : 
                `Markets are closed. Next open: ${marketHours.timeUntilOpen}`
        };
    }

    /**
     * Calculate retry delay for rate limited requests
     * @param {Object} metadata - Request metadata
     * @returns {number} - Retry delay in seconds
     */
    calculateRetryDelay(metadata) {
        // Base delay with exponential backoff
        const baseDelay = 30; // 30 seconds
        const attemptCount = metadata.attemptCount || 1;
        const backoffMultiplier = Math.min(attemptCount * 2, 10); // Cap at 10x
        
        return baseDelay * backoffMultiplier;
    }

    /**
     * Get suggested timeout for requests
     * @param {Object} context - Request context
     * @returns {number} - Suggested timeout in milliseconds
     */
    getSuggestedTimeout(context) {
        const complexity = context.queryComplexity || 'medium';
        
        const timeouts = {
            low: constants.TIME.TEN_SECONDS,
            medium: constants.TIME.THIRTY_SECONDS,
            high: constants.TIME.ONE_MINUTE
        };
        
        return timeouts[complexity] || timeouts.medium;
    }

    /**
     * Suggest alternative data sources
     * @param {Object} context - Request context
     * @returns {Array} - Alternative data suggestions
     */
    suggestAlternativeDataSources(context) {
        const suggestions = [];
        
        if (context.tickers && context.tickers.length > 0) {
            suggestions.push('Try asking about related stocks or ETFs');
            suggestions.push('Consider broader market context');
        }
        
        suggestions.push('Check market hours and try again during trading');
        suggestions.push('Ask for general market insights instead');
        suggestions.push('Request technical analysis of available data');
        
        return suggestions;
    }

    /**
     * Get context-specific suggestions
     * @param {string} errorType - Type of error
     * @param {Object} context - Request context
     * @returns {Array} - Context-specific suggestions
     */
    getContextSpecificSuggestions(errorType, context) {
        const suggestions = [];
        
        if (context.queryType === 'price' && errorType === 'marketDataUnavailable') {
            suggestions.push('Try asking about technical indicators instead');
            suggestions.push('Ask for trend analysis based on available data');
        }
        
        if (context.queryType === 'technical' && errorType === 'insufficientData') {
            suggestions.push('Ask for fundamental analysis instead');
            suggestions.push('Request broader market commentary');
        }
        
        if (context.hasTickers && errorType === 'serviceUnavailable') {
            suggestions.push('Try asking about market trends instead of specific stocks');
            suggestions.push('Request general trading insights');
        }
        
        return suggestions;
    }

    /**
     * Sanitize error object for logging
     * @param {Error} error - Original error
     * @returns {Object} - Sanitized error
     */
    sanitizeError(error) {
        if (!error) return { message: 'Unknown error' };
        
        return {
            name: error.name || 'Error',
            message: error.message || 'No message',
            stack: error.stack ? error.stack.split('\n').slice(0, 3).join('\n') : 'No stack',
            code: error.code || 'NO_CODE'
        };
    }

    /**
     * Sanitize context for error responses
     * @param {Object} context - Original context
     * @returns {Object} - Sanitized context
     */
    sanitizeContext(context) {
        return {
            hasTickers: !!(context.tickers && context.tickers.length > 0),
            queryType: context.queryType || 'unknown',
            queryComplexity: context.queryComplexity || 'unknown',
            marketContext: this.extractMarketContext(context),
            timestamp: new Date().toISOString()
        };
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
            session: this.getCurrentMarketSession(new Date()),
            volatility: context.volatility || 'unknown'
        };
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
            attemptCount: metadata.attemptCount || 1,
            processingTime: metadata.latency || 0,
            queryComplexity: context.queryComplexity || 'unknown',
            marketContext: this.extractMarketContext(context),
            ...metadata
        };
    }

    /**
     * Log error with context
     * @param {Error} error - The error
     * @param {Object} context - Request context
     * @param {Object} metadata - Request metadata
     * @param {string} errorType - Categorized error type
     */
    logError(error, context, metadata, errorType) {
        const logData = {
            errorType,
            error: this.sanitizeError(error),
            context: this.sanitizeContext(context),
            metadata: this.buildMetadata(metadata, context),
            timestamp: new Date().toISOString()
        };

        if (errorType === 'marketData' || errorType === 'network') {
            logger.warn('AI tool error (recoverable):', logData);
        } else if (errorType === 'analysis' || errorType === 'tools') {
            logger.error('AI tool error (moderate):', logData);
        } else {
            logger.error('AI tool error (severe):', logData);
        }
    }

    /**
     * Create fallback error response
     * @param {Error} error - Original error
     * @param {Object} context - Request context
     * @param {Object} metadata - Request metadata
     * @returns {Object} - Fallback error response
     */
    createFallbackError(error, context, metadata) {
        return {
            success: false,
            error: {
                type: 'generic',
                message: "I'm experiencing technical difficulties. Please try again in a moment.",
                suggestion: "If the problem persists, try asking a simpler question or try again later.",
                severity: "medium"
            },
            timestamp: new Date().toISOString(),
            context: this.sanitizeContext(context),
            metadata: this.buildMetadata(metadata, context),
            recovery: {
                immediate: "Wait a moment and try again",
                alternative: "Ask a different question",
                longTerm: "Try again in a few minutes"
            }
        };
    }
}

module.exports = ErrorHandler;
