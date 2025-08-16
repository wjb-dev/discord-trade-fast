// Trading-Specific Error Handler
// File: src/ai/TradingErrorHandler.js

const logger = require('../core/Logger');
const constants = require('../config/constants');

/**
 * Trading-Specific Error Handler
 * Provides helpful guidance and fallback options when trading analysis fails
 */
class TradingErrorHandler {
    constructor() {
        // Trading-specific error categories
        this.errorCategories = {
            marketData: {
                unavailable: 'market_data_unavailable',
                stale: 'market_data_stale',
                incomplete: 'market_data_incomplete',
                invalid: 'market_data_invalid'
            },
            analysis: {
                failed: 'analysis_failed',
                insufficient: 'insufficient_data',
                timeout: 'analysis_timeout',
                complex: 'analysis_too_complex'
            },
            trading: {
                marketClosed: 'market_closed',
                symbolNotFound: 'symbol_not_found',
                unsupported: 'unsupported_trading_type',
                riskHigh: 'risk_too_high'
            },
            user: {
                unclear: 'query_unclear',
                tooBroad: 'query_too_broad',
                tooSpecific: 'query_too_specific',
                invalidFormat: 'invalid_format'
            },
            system: {
                overloaded: 'system_overloaded',
                maintenance: 'system_maintenance',
                rateLimited: 'rate_limited',
                network: 'network_error'
            }
        };

        // Trading-specific error messages and guidance
        this.errorTemplates = {
            market_data_unavailable: {
                message: "I can't access the market data you requested right now. This could be due to market hours, service maintenance, or temporary connectivity issues.",
                traderGuidance: {
                    immediate: "Check if markets are open and try again in a few minutes",
                    alternative: "Ask about a different stock or ETF that might have available data",
                    longTerm: "Consider market hours - data is most reliable during trading sessions"
                },
                fallbackOptions: [
                    "Try asking about a major index like SPY or QQQ",
                    "Ask for general market insights instead of specific stock data",
                    "Request technical analysis based on available information"
                ],
                severity: "medium",
                retryable: true
            },
            market_data_stale: {
                message: "The market data I have is older than ideal for making current trading decisions. This could affect the accuracy of my analysis.",
                traderGuidance: {
                    immediate: "Ask for real-time data during market hours",
                    alternative: "Request analysis based on available data with freshness warnings",
                    longTerm: "Use during market hours for most accurate real-time data"
                },
                fallbackOptions: [
                    "I can still provide analysis based on the data I have",
                    "Ask for general market commentary and trends",
                    "Request technical analysis with data age warnings"
                ],
                severity: "low",
                retryable: true
            },
            analysis_failed: {
                message: "I couldn't complete the trading analysis you requested. This might be due to insufficient data, complexity, or a temporary processing issue.",
                traderGuidance: {
                    immediate: "Try rephrasing your question with more specific details",
                    alternative: "Break down complex analysis into simpler parts",
                    longTerm: "Start with basic questions and build up to complex analysis"
                },
                fallbackOptions: [
                    "Ask for a simpler analysis of the same stock",
                    "Request basic price and trend information",
                    "Ask about general market conditions instead"
                ],
                severity: "medium",
                retryable: true
            },
            insufficient_data: {
                message: "I don't have enough data to provide a complete analysis of your request. This often happens with newer stocks, low-volume securities, or specific time periods.",
                traderGuidance: {
                    immediate: "Try asking about a more liquid stock or broader market",
                    alternative: "Request analysis based on available data with limitations noted",
                    longTerm: "Focus on major stocks and ETFs for most reliable analysis"
                },
                fallbackOptions: [
                    "Ask about a major stock like AAPL, MSFT, or TSLA",
                    "Request general market analysis instead",
                    "Ask for available data with clear limitations"
                ],
                severity: "medium",
                retryable: false
            },
            market_closed: {
                message: "Markets are currently closed, so I can't provide real-time trading data. However, I can still help with analysis based on the most recent available data.",
                traderGuidance: {
                    immediate: "I can analyze recent market data and provide insights",
                    alternative: "Ask for technical analysis or fundamental research",
                    longTerm: "Use during market hours for real-time trading data"
                },
                fallbackOptions: [
                    "Ask for technical analysis of recent price action",
                    "Request fundamental analysis and company research",
                    "Get insights on market trends and patterns"
                ],
                severity: "low",
                retryable: false
            },
            symbol_not_found: {
                message: "I couldn't find the stock symbol you mentioned. This could be due to a typo, delisting, or the symbol not being available in my data sources.",
                traderGuidance: {
                    immediate: "Check the spelling and try again",
                    alternative: "Ask about a similar stock or major index",
                    longTerm: "Use standard ticker symbols (e.g., AAPL, MSFT, SPY)"
                },
                fallbackOptions: [
                    "Try a major stock like AAPL, MSFT, or GOOGL",
                    "Ask about an ETF like SPY, QQQ, or IWM",
                    "Request help finding the correct symbol"
                ],
                severity: "low",
                retryable: true
            },
            query_unclear: {
                message: "I'm not sure what trading analysis you're looking for. Could you be more specific about what you'd like to know?",
                traderGuidance: {
                    immediate: "Specify the stock, time frame, and type of analysis",
                    alternative: "Use examples like 'What's the technical analysis for AAPL?'",
                    longTerm: "Learn to structure queries for better results"
                },
                fallbackOptions: [
                    "Try: 'What's the price of AAPL?'",
                    "Try: 'Show me technical analysis for MSFT'",
                    "Try: 'Compare AAPL vs MSFT performance'"
                ],
                severity: "low",
                retryable: true
            },
            query_too_broad: {
                message: "Your question is quite broad. I can provide better analysis if you're more specific about what you want to know.",
                traderGuidance: {
                    immediate: "Focus on a specific stock, sector, or analysis type",
                    alternative: "Break down broad questions into specific parts",
                    longTerm: "Start specific and expand if needed"
                },
                fallbackOptions: [
                    "Ask about a specific stock: 'What's happening with AAPL?'",
                    "Focus on a sector: 'How is the tech sector performing?'",
                    "Request specific analysis: 'Show me support/resistance for SPY'"
                ],
                severity: "low",
                retryable: true
            },
            system_overloaded: {
                message: "I'm processing a lot of trading requests right now. Your question is important and I'll get to it as soon as possible.",
                traderGuidance: {
                    immediate: "Wait a moment and try again",
                    alternative: "Simplify your question for faster processing",
                    longTerm: "Consider asking during less busy periods"
                },
                fallbackOptions: [
                    "Try a simpler question while you wait",
                    "Ask for basic price information",
                    "Check back in a few minutes"
                ],
                severity: "low",
                retryable: true
            },
            rate_limited: {
                message: "You're asking questions very quickly. I need a moment to process each request properly to give you accurate trading analysis.",
                traderGuidance: {
                    immediate: "Wait a few seconds before asking another question",
                    alternative: "Combine multiple questions into one request",
                    longTerm: "Batch related questions together"
                },
                fallbackOptions: [
                    "Ask multiple questions in one message",
                    "Wait 5-10 seconds between questions",
                    "Use the expand feature for more details"
                ],
                severity: "low",
                retryable: true
            }
        };

        // Fallback analysis strategies
        this.fallbackStrategies = {
            price: {
                primary: 'get_latest_available_price',
                alternatives: ['get_previous_close', 'get_daily_summary', 'get_market_overview']
            },
            analysis: {
                primary: 'get_basic_technical_analysis',
                alternatives: ['get_fundamental_overview', 'get_market_context', 'get_trend_analysis']
            },
            news: {
                primary: 'get_recent_news_summary',
                alternatives: ['get_market_sentiment', 'get_sector_overview', 'get_economic_context']
            },
            comparison: {
                primary: 'get_basic_comparison',
                alternatives: ['get_individual_analysis', 'get_sector_comparison', 'get_market_overview']
            }
        };

        // Query improvement suggestions
        this.queryImprovements = {
            price: [
                "Be specific: 'What's the current price of AAPL?'",
                "Include time frame: 'What was AAPL's price at market close?'",
                "Add context: 'Show me AAPL price with volume and change'"
            ],
            analysis: [
                "Specify type: 'Give me technical analysis for AAPL'",
                "Include time frame: 'Show me AAPL's 1-month technical analysis'",
                "Add indicators: 'What's AAPL's RSI and MACD showing?'"
            ],
            news: [
                "Be specific: 'What's the latest news affecting AAPL?'",
                "Include time frame: 'What happened with AAPL today?'",
                "Add context: 'How is AAPL news affecting the tech sector?'"
            ],
            comparison: [
                "Compare specific stocks: 'Compare AAPL vs MSFT performance'",
                "Include time frame: 'Compare AAPL vs MSFT over the last month'",
                "Add metrics: 'Compare AAPL vs MSFT P/E ratios and growth'"
            ]
        };
    }

    /**
     * Handle trading-specific errors with helpful guidance
     */
    handleTradingError(error, context = {}) {
        try {
            // Categorize the error
            const errorCategory = this.categorizeTradingError(error);
            const errorType = this.determineTradingErrorType(error, errorCategory);

            // Get error template
            const template = this.errorTemplates[errorType] || this.errorTemplates.analysis_failed;

            // Create enhanced error response
            const errorResponse = this.createTradingErrorResponse(errorType, template, error, context);

            // Add fallback options if available
            if (template.fallbackOptions) {
                errorResponse.fallbackOptions = template.fallbackOptions;
            }

            // Add query improvement suggestions
            const queryType = this.detectQueryType(context.query);
            if (queryType && this.queryImprovements[queryType]) {
                errorResponse.queryImprovements = this.queryImprovements[queryType];
            }

            // Add trading-specific context
            errorResponse.tradingContext = this.getTradingContext(context);

            return errorResponse;

        } catch (handlerError) {
            logger.error('Trading error handler failed:', handlerError);
            return this.createFallbackErrorResponse(error, context);
        }
    }

    /**
     * Categorize trading error
     */
    categorizeTradingError(error) {
        if (!error) return 'system';

        const message = (error.message || '').toLowerCase();
        const stack = (error.stack || '').toLowerCase();

        // Check for specific trading error patterns
        if (message.includes('market') || message.includes('data') || message.includes('price')) {
            return 'marketData';
        }

        if (message.includes('analysis') || message.includes('processing') || message.includes('compute')) {
            return 'analysis';
        }

        if (message.includes('trading') || message.includes('symbol') || message.includes('stock')) {
            return 'trading';
        }

        if (message.includes('query') || message.includes('unclear') || message.includes('format')) {
            return 'user';
        }

        if (message.includes('overload') || message.includes('rate limit') || message.includes('maintenance')) {
            return 'system';
        }

        return 'analysis';
    }

    /**
     * Determine specific trading error type
     */
    determineTradingErrorType(error, category) {
        const message = (error.message || '').toLowerCase();

        switch (category) {
            case 'marketData':
                if (message.includes('unavailable') || message.includes('not found')) {
                    return 'market_data_unavailable';
                }
                if (message.includes('stale') || message.includes('old')) {
                    return 'market_data_stale';
                }
                if (message.includes('incomplete') || message.includes('partial')) {
                    return 'market_data_incomplete';
                }
                return 'market_data_invalid';

            case 'analysis':
                if (message.includes('insufficient') || message.includes('not enough')) {
                    return 'insufficient_data';
                }
                if (message.includes('timeout') || message.includes('too long')) {
                    return 'analysis_timeout';
                }
                if (message.includes('complex') || message.includes('too difficult')) {
                    return 'analysis_too_complex';
                }
                return 'analysis_failed';

            case 'trading':
                if (message.includes('market closed') || message.includes('after hours')) {
                    return 'market_closed';
                }
                if (message.includes('symbol') || message.includes('ticker')) {
                    return 'symbol_not_found';
                }
                if (message.includes('unsupported') || message.includes('not supported')) {
                    return 'unsupported_trading_type';
                }
                return 'analysis_failed';

            case 'user':
                if (message.includes('unclear') || message.includes('not sure')) {
                    return 'query_unclear';
                }
                if (message.includes('too broad') || message.includes('vague')) {
                    return 'query_too_broad';
                }
                if (message.includes('format') || message.includes('invalid')) {
                    return 'invalid_format';
                }
                return 'query_unclear';

            case 'system':
                if (message.includes('overload') || message.includes('busy')) {
                    return 'system_overloaded';
                }
                if (message.includes('rate limit') || message.includes('too many')) {
                    return 'rate_limited';
                }
                if (message.includes('maintenance') || message.includes('down')) {
                    return 'system_maintenance';
                }
                return 'system_overloaded';

            default:
                return 'analysis_failed';
        }
    }

    /**
     * Create trading-specific error response
     */
    createTradingErrorResponse(errorType, template, error, context) {
        const response = {
            success: false,
            error: {
                type: errorType,
                message: template.message,
                severity: template.severity,
                retryable: template.retryable,
                originalError: this.sanitizeError(error)
            },
            traderGuidance: template.traderGuidance,
            timestamp: new Date().toISOString(),
            context: this.sanitizeContext(context),
            suggestions: this.generateTradingSuggestions(errorType, context)
        };

        // Add market-specific information
        if (errorType.includes('market')) {
            response.marketInfo = this.getMarketInfo();
        }

        // Add trading-specific recommendations
        if (errorType.includes('analysis')) {
            response.alternativeApproaches = this.getAlternativeApproaches(context);
        }

        return response;
    }

    /**
     * Generate trading-specific suggestions
     */
    generateTradingSuggestions(errorType, context) {
        const suggestions = [];

        // Add general trading suggestions
        suggestions.push("Remember: Markets are most active during 9:30 AM - 4:00 PM ET");
        suggestions.push("For real-time data, ask during market hours");
        suggestions.push("Use specific ticker symbols (e.g., AAPL, MSFT, SPY)");

        // Add error-specific suggestions
        if (errorType.includes('market_data')) {
            suggestions.push("Try asking about major stocks and ETFs first");
            suggestions.push("Check if markets are open before requesting real-time data");
        }

        if (errorType.includes('analysis')) {
            suggestions.push("Start with simple questions and build complexity");
            suggestions.push("Specify the type of analysis you want (technical, fundamental, etc.)");
        }

        if (errorType.includes('query')) {
            suggestions.push("Be specific about stock, time frame, and analysis type");
            suggestions.push("Use examples like 'What's the technical analysis for AAPL?'");
        }

        return suggestions;
    }

    /**
     * Get alternative approaches for failed analysis
     */
    getAlternativeApproaches(context) {
        const queryType = this.detectQueryType(context.query);
        const approaches = [];

        if (queryType && this.fallbackStrategies[queryType]) {
            const strategy = this.fallbackStrategies[queryType];
            approaches.push(`Primary: ${strategy.primary}`);
            strategy.alternatives.forEach(alt => {
                approaches.push(`Alternative: ${alt}`);
            });
        } else {
            approaches.push("Try asking for basic price information");
            approaches.push("Request general market overview");
            approaches.push("Ask about major indices like SPY or QQQ");
        }

        return approaches;
    }

    /**
     * Detect query type from context
     */
    detectQueryType(query) {
        if (!query) return null;

        const lowerQuery = query.toLowerCase();

        if (/\b(price|quote|cost|trading at|current)\b/.test(lowerQuery)) return 'price';
        if (/\b(analysis|analyze|research|technical|fundamental)\b/.test(lowerQuery)) return 'analysis';
        if (/\b(news|happened|why|earnings|announcement)\b/.test(lowerQuery)) return 'news';
        if (/\b(compare|vs|versus|better|worse)\b/.test(lowerQuery)) return 'comparison';

        return null;
    }

    /**
     * Get market information
     */
    getMarketInfo() {
        const now = new Date();
        const hour = now.getHours();
        const day = now.getDay();
        const isMarketOpen = day >= 1 && day <= 5 && hour >= 9 && hour < 16;

        return {
            isOpen: isMarketOpen,
            currentTime: now.toLocaleTimeString('en-US', { timeZone: 'America/New_York' }),
            nextOpen: this.getNextMarketOpen(now),
            timeUntilOpen: this.getTimeUntilMarketOpen(now)
        };
    }

    /**
     * Get next market open time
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

        return next.toLocaleString('en-US', { timeZone: 'America/New_York' });
    }

    /**
     * Get time until market open
     */
    getTimeUntilMarketOpen(now) {
        const nextOpen = this.getNextMarketOpen(now);
        const nextOpenDate = new Date(nextOpen);
        const diff = nextOpenDate - now;
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

        if (hours > 0) return `${hours}h ${minutes}m`;
        return `${minutes}m`;
    }

    /**
     * Get trading context
     */
    getTradingContext(context) {
        return {
            hasTickers: !!(context.tickers && context.tickers.length > 0),
            queryType: this.detectQueryType(context.query),
            marketHours: this.getMarketInfo(),
            complexity: this.assessQueryComplexity(context.query),
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Assess query complexity
     */
    assessQueryComplexity(query) {
        if (!query) return 'unknown';

        const wordCount = query.split(/\s+/).length;
        const hasTickers = /\$[A-Z]{2,5}|\b[A-Z]{2,5}\b/.test(query);
        const hasTechnicalTerms = /support|resistance|trend|volume|momentum|rsi|macd|bollinger|fibonacci/i.test(query);
        const hasComparisons = /compare|vs|versus|better|worse|stronger/i.test(query);

        let complexity = 1;
        if (wordCount > 15) complexity++;
        if (hasTickers && hasTechnicalTerms) complexity++;
        if (hasComparisons) complexity++;
        if (hasTechnicalTerms && wordCount > 10) complexity++;

        if (complexity >= 4) return 'high';
        if (complexity >= 2) return 'medium';
        return 'low';
    }

    /**
     * Sanitize error for response
     */
    sanitizeError(error) {
        if (!error) return null;

        return {
            message: error.message || 'Unknown error',
            type: error.name || 'Error',
            code: error.code || null
        };
    }

    /**
     * Sanitize context for response
     */
    sanitizeContext(context) {
        return {
            hasTickers: !!(context.tickers && context.tickers.length > 0),
            queryType: this.detectQueryType(context.query),
            marketHours: this.getMarketInfo(),
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Create fallback error response
     */
    createFallbackErrorResponse(error, context) {
        return {
            success: false,
            error: {
                type: 'generic_trading_error',
                message: "Something went wrong with your trading analysis request. I'm here to help, but I need a moment to get back to full capacity.",
                severity: 'medium',
                retryable: true
            },
            traderGuidance: {
                immediate: "Try again in a few moments",
                alternative: "Ask a simpler question while you wait",
                longTerm: "I'll be back to full capacity shortly"
            },
            suggestions: [
                "Try asking about a major stock like AAPL or MSFT",
                "Ask for basic market information",
                "Wait a moment and try your original question again"
            ],
            timestamp: new Date().toISOString(),
            context: this.sanitizeContext(context)
        };
    }

    /**
     * Get error handling statistics
     */
    getErrorHandlingStats() {
        return {
            errorCategories: Object.keys(this.errorCategories),
            errorTemplates: Object.keys(this.errorTemplates),
            fallbackStrategies: Object.keys(this.fallbackStrategies),
            queryImprovements: Object.keys(this.queryImprovements)
        };
    }
}

module.exports = TradingErrorHandler;
