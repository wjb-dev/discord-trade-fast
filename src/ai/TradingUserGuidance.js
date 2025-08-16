// Trading User Guidance System
// File: src/ai/TradingUserGuidance.js

const logger = require('../core/Logger');
const constants = require('../config/constants');

/**
 * Trading User Guidance System
 * Provides proactive guidance for better query formulation and trading analysis
 */
class TradingUserGuidance {
    constructor() {
        // Query templates for common trading requests
        this.queryTemplates = {
            price: {
                basic: "What's the current price of {SYMBOL}?",
                detailed: "Show me {SYMBOL} price with volume, change, and daily range",
                historical: "What was {SYMBOL} price at {TIME}?",
                comparison: "Compare {SYMBOL1} vs {SYMBOL2} current prices"
            },
            analysis: {
                technical: "Give me technical analysis for {SYMBOL}",
                fundamental: "What's the fundamental analysis for {SYMBOL}?",
                support_resistance: "Show me support and resistance levels for {SYMBOL}",
                indicators: "What are {SYMBOL}'s RSI, MACD, and moving averages showing?",
                trend: "What's the trend analysis for {SYMBOL} over {TIMEFRAME}?"
            },
            news: {
                recent: "What's the latest news affecting {SYMBOL}?",
                earnings: "When are {SYMBOL} earnings and what's expected?",
                sector: "How is {SYMBOL} news affecting the {SECTOR} sector?",
                market: "What market news is driving {SYMBOL} movement?"
            },
            comparison: {
                performance: "Compare {SYMBOL1} vs {SYMBOL2} performance over {TIMEFRAME}",
                metrics: "Compare {SYMBOL1} vs {SYMBOL2} P/E ratios, growth, and volatility",
                sector: "How do {SYMBOL1} and {SYMBOL2} compare within the {SECTOR} sector?"
            },
            market: {
                overview: "What's the overall market sentiment today?",
                sector: "How is the {SECTOR} sector performing?",
                indices: "What are SPY, QQQ, and IWM showing for market direction?",
                volatility: "What's the current market volatility and what's driving it?"
            }
        };

        // Best practices for trading queries
        this.bestPractices = {
            general: [
                "Be specific about what you want to know",
                "Include the stock symbol or ticker",
                "Specify the time frame when relevant",
                "Ask one question at a time for best results"
            ],
            price: [
                "Use specific ticker symbols (e.g., AAPL, MSFT, SPY)",
                "Include time context (current, at close, yesterday)",
                "Specify if you want additional data (volume, change, range)"
            ],
            analysis: [
                "Specify the type of analysis (technical, fundamental, both)",
                "Include the time frame (1 day, 1 week, 1 month, etc.)",
                "Mention specific indicators if you want them (RSI, MACD, etc.)"
            ],
            news: [
                "Be specific about the type of news (earnings, company, sector, market)",
                "Include time context (today, this week, recent)",
                "Ask about impact on price or sector performance"
            ],
            comparison: [
                "Compare similar types of companies or assets",
                "Include the comparison metric (price, performance, fundamentals)",
                "Specify the time frame for comparison"
            ]
        };

        // Common mistakes and how to fix them
        this.commonMistakes = {
            too_vague: {
                examples: [
                    "What's happening?",
                    "Tell me about stocks",
                    "How's the market?"
                ],
                fixes: [
                    "What's happening with AAPL today?",
                    "Tell me about tech stocks this week",
                    "How's the overall market sentiment today?"
                ]
            },
            too_complex: {
                examples: [
                    "Analyze all stocks in the S&P 500 and compare their technical indicators with fundamental data while considering market sentiment and economic factors"
                ],
                fixes: [
                    "Start with: What's the overall market sentiment today?",
                    "Then ask: How is the tech sector performing?",
                    "Finally: Give me technical analysis for AAPL"
                ]
            },
            wrong_symbols: {
                examples: [
                    "What's the price of apple?",
                    "Show me microsoft stock",
                    "How's tesla doing?"
                ],
                fixes: [
                    "Use ticker symbols: AAPL, MSFT, TSLA",
                    "Or be very specific: 'What's the price of Apple Inc. (AAPL)?'"
                ]
            },
            missing_context: {
                examples: [
                    "What's the analysis?",
                    "Show me the news",
                    "Compare these stocks"
                ],
                fixes: [
                    "What's the technical analysis for AAPL?",
                    "Show me the latest news affecting MSFT",
                    "Compare AAPL vs MSFT performance over the last month"
                ]
            }
        };

        // Proactive guidance triggers
        this.guidanceTriggers = {
            newUser: {
                condition: "first_time_user",
                message: "Welcome! I'm here to help with your trading analysis. Here are some tips to get the best results:",
                tips: [
                    "Use specific ticker symbols (e.g., AAPL, MSFT, SPY)",
                    "Be clear about what type of analysis you want",
                    "Ask one question at a time for detailed answers"
                ]
            },
            marketHours: {
                condition: "market_closed",
                message: "Markets are currently closed, but I can still help with analysis based on recent data:",
                tips: [
                    "Ask for technical analysis of recent price action",
                    "Request fundamental analysis and company research",
                    "Get insights on market trends and patterns"
                ]
            },
            complexQuery: {
                condition: "high_complexity",
                message: "Your question is quite complex. Here's how to break it down for better results:",
                tips: [
                    "Start with the main stock or sector you're interested in",
                    "Ask for one type of analysis at a time",
                    "Build up to complex comparisons step by step"
                ]
            },
            lowVolume: {
                condition: "low_volume_stock",
                message: "This stock has low trading volume, which may limit my analysis. Consider:",
                tips: [
                    "Asking about a more liquid stock in the same sector",
                    "Requesting analysis based on available data with limitations noted",
                    "Focusing on major stocks and ETFs for most reliable analysis"
                ]
            }
        };

        // Query improvement suggestions
        this.improvementSuggestions = {
            price: {
                basic: "Try: 'What's the current price of AAPL?'",
                detailed: "Try: 'Show me AAPL price with volume and daily range'",
                historical: "Try: 'What was AAPL price at market close yesterday?'"
            },
            analysis: {
                technical: "Try: 'Give me technical analysis for AAPL'",
                fundamental: "Try: 'What's the fundamental analysis for MSFT?'",
                indicators: "Try: 'What are AAPL's RSI and MACD showing?'"
            },
            news: {
                recent: "Try: 'What's the latest news affecting AAPL?'",
                earnings: "Try: 'When are MSFT earnings and what's expected?'",
                impact: "Try: 'How is AAPL news affecting the tech sector?'"
            },
            comparison: {
                performance: "Try: 'Compare AAPL vs MSFT performance over the last month'",
                metrics: "Try: 'Compare AAPL vs MSFT P/E ratios and growth'",
                sector: "Try: 'How do AAPL and MSFT compare within the tech sector?'"
            }
        };
    }

    /**
     * Provide proactive guidance based on user context
     */
    provideProactiveGuidance(context) {
        const guidance = {
            type: 'proactive',
            message: '',
            tips: [],
            examples: [],
            timestamp: new Date().toISOString()
        };

        // Check for guidance triggers
        if (context.isFirstTimeUser) {
            const trigger = this.guidanceTriggers.newUser;
            guidance.message = trigger.message;
            guidance.tips = trigger.tips;
            guidance.examples = this.getExampleQueries('general');
        } else if (context.marketClosed) {
            const trigger = this.guidanceTriggers.marketHours;
            guidance.message = trigger.message;
            guidance.tips = trigger.tips;
            guidance.examples = this.getExampleQueries('market');
        } else if (context.queryComplexity === 'high') {
            const trigger = this.guidanceTriggers.complexQuery;
            guidance.message = trigger.message;
            guidance.tips = trigger.tips;
            guidance.examples = this.getExampleQueries('analysis');
        } else if (context.lowVolumeStock) {
            const trigger = this.guidanceTriggers.lowVolume;
            guidance.message = trigger.message;
            guidance.tips = trigger.tips;
            guidance.examples = this.getExampleQueries('price');
        }

        return guidance;
    }

    /**
     * Provide query improvement suggestions
     */
    provideQueryImprovements(query, context) {
        const improvements = {
            type: 'improvement',
            originalQuery: query,
            suggestions: [],
            examples: [],
            bestPractices: [],
            timestamp: new Date().toISOString()
        };

        // Analyze query and provide specific improvements
        const queryType = this.detectQueryType(query);
        const complexity = this.assessQueryComplexity(query);
        const issues = this.identifyQueryIssues(query);

        // Add specific improvement suggestions
        if (queryType && this.improvementSuggestions[queryType]) {
            improvements.suggestions = this.improvementSuggestions[queryType];
        }

        // Add best practices for the query type
        if (queryType && this.bestPractices[queryType]) {
            improvements.bestPractices = this.bestPractices[queryType];
        }

        // Add general best practices
        improvements.bestPractices.push(...this.bestPractices.general);

        // Add examples based on query type
        if (queryType) {
            improvements.examples = this.getExampleQueries(queryType);
        }

        // Add specific fixes for identified issues
        if (issues.length > 0) {
            improvements.issues = issues.map(issue => ({
                type: issue.type,
                description: issue.description,
                fix: issue.fix
            }));
        }

        return improvements;
    }

    /**
     * Get example queries for a specific type
     */
    getExampleQueries(queryType) {
        const examples = [];

        if (this.queryTemplates[queryType]) {
            const templates = this.queryTemplates[queryType];
            
            Object.values(templates).forEach(template => {
                // Replace placeholders with actual examples
                const example = template
                    .replace('{SYMBOL}', 'AAPL')
                    .replace('{SYMBOL1}', 'AAPL')
                    .replace('{SYMBOL2}', 'MSFT')
                    .replace('{TIME}', 'market close')
                    .replace('{TIMEFRAME}', 'the last month')
                    .replace('{SECTOR}', 'tech');

                examples.push(example);
            });
        }

        return examples;
    }

    /**
     * Detect query type from user input
     */
    detectQueryType(query) {
        if (!query) return null;

        const lowerQuery = query.toLowerCase();

        if (/\b(price|quote|cost|trading at|current)\b/.test(lowerQuery)) return 'price';
        if (/\b(analysis|analyze|research|technical|fundamental)\b/.test(lowerQuery)) return 'analysis';
        if (/\b(news|happened|why|earnings|announcement)\b/.test(lowerQuery)) return 'news';
        if (/\b(compare|vs|versus|better|worse|stronger)\b/.test(lowerQuery)) return 'comparison';
        if (/\b(market|economy|sector|trend|direction|sentiment)\b/.test(lowerQuery)) return 'market';

        return null;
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
        const hasMultipleRequests = /\band\b|\bor\b|\balso\b/i.test(query);

        let complexity = 1;
        if (wordCount > 15) complexity++;
        if (hasTickers && hasTechnicalTerms) complexity++;
        if (hasComparisons) complexity++;
        if (hasTechnicalTerms && wordCount > 10) complexity++;
        if (hasMultipleRequests) complexity++;

        if (complexity >= 4) return 'high';
        if (complexity >= 2) return 'medium';
        return 'low';
    }

    /**
     * Identify specific issues in the query
     */
    identifyQueryIssues(query) {
        const issues = [];

        // Check for common mistakes
        Object.entries(this.commonMistakes).forEach(([type, mistake]) => {
            mistake.examples.forEach(example => {
                if (this.isSimilarQuery(query, example)) {
                    issues.push({
                        type: type,
                        description: `Query is too ${type.replace('_', ' ')}`,
                        fix: mistake.fixes[0] // Use first fix as default
                    });
                }
            });
        });

        // Check for missing ticker symbols
        if (!/\$[A-Z]{2,5}|\b[A-Z]{2,5}\b/.test(query) && 
            /\b(stock|price|analysis|news|compare)\b/i.test(query)) {
            issues.push({
                type: 'missing_symbol',
                description: 'Query mentions stocks but doesn\'t specify which ones',
                fix: 'Include specific ticker symbols (e.g., AAPL, MSFT, SPY)'
            });
        }

        // Check for overly complex queries
        const complexity = this.assessQueryComplexity(query);
        if (complexity === 'high') {
            issues.push({
                type: 'too_complex',
                description: 'Query is very complex and may not get the best results',
                fix: 'Break down into simpler, focused questions'
            });
        }

        return issues;
    }

    /**
     * Check if two queries are similar
     */
    isSimilarQuery(query1, query2) {
        const words1 = new Set(query1.toLowerCase().split(/\s+/));
        const words2 = new Set(query2.toLowerCase().split(/\s+/));

        const intersection = new Set([...words1].filter(x => words2.has(x)));
        const union = new Set([...words1, ...words2]);

        return intersection.size / union.size > 0.6; // 60% similarity threshold
    }

    /**
     * Provide contextual help based on current conversation
     */
    provideContextualHelp(conversationContext) {
        const help = {
            type: 'contextual',
            suggestions: [],
            examples: [],
            timestamp: new Date().toISOString()
        };

        // Analyze conversation context
        if (conversationContext.recentQueries) {
            const queryTypes = conversationContext.recentQueries.map(q => this.detectQueryType(q));
            const mostCommonType = this.getMostCommonType(queryTypes);

            if (mostCommonType) {
                help.suggestions.push(`You've been asking about ${mostCommonType} data. Here are some ways to get more detailed information:`);
                help.examples = this.getExampleQueries(mostCommonType);
            }
        }

        // Add market-specific suggestions
        if (conversationContext.marketHours) {
            help.suggestions.push("Markets are open - great time for real-time data and analysis!");
        } else {
            help.suggestions.push("Markets are closed, but I can still help with analysis based on recent data.");
        }

        return help;
    }

    /**
     * Get most common query type from array
     */
    getMostCommonType(queryTypes) {
        const counts = {};
        queryTypes.forEach(type => {
            if (type) {
                counts[type] = (counts[type] || 0) + 1;
            }
        });

        let mostCommon = null;
        let maxCount = 0;

        Object.entries(counts).forEach(([type, count]) => {
            if (count > maxCount) {
                maxCount = count;
                mostCommon = type;
            }
        });

        return mostCommon;
    }

    /**
     * Provide learning path for new users
     */
    provideLearningPath() {
        return {
            type: 'learning_path',
            title: "Getting Started with Trading Analysis",
            steps: [
                {
                    step: 1,
                    title: "Start with Basic Price Information",
                    description: "Learn to get current prices and basic stock data",
                    examples: [
                        "What's the current price of AAPL?",
                        "Show me MSFT stock price with change",
                        "What was SPY price at market close?"
                    ]
                },
                {
                    step: 2,
                    title: "Request Technical Analysis",
                    description: "Get technical analysis and chart patterns",
                    examples: [
                        "Give me technical analysis for AAPL",
                        "What are MSFT's support and resistance levels?",
                        "Show me SPY trend analysis over the last month"
                    ]
                },
                {
                    step: 3,
                    title: "Ask for News and Context",
                    description: "Understand what's driving stock movements",
                    examples: [
                        "What's the latest news affecting AAPL?",
                        "How is MSFT news affecting the tech sector?",
                        "What market news is driving SPY movement?"
                    ]
                },
                {
                    step: 4,
                    title: "Compare Stocks and Sectors",
                    description: "Learn to compare different investments",
                    examples: [
                        "Compare AAPL vs MSFT performance",
                        "How do tech stocks compare to the overall market?",
                        "Compare SPY vs QQQ for market direction"
                    ]
                }
            ],
            tips: [
                "Start simple and build complexity",
                "Use specific ticker symbols",
                "Ask one question at a time",
                "Use during market hours for real-time data"
            ]
        };
    }

    /**
     * Get guidance statistics
     */
    getGuidanceStats() {
        return {
            queryTemplates: Object.keys(this.queryTemplates),
            bestPractices: Object.keys(this.bestPractices),
            commonMistakes: Object.keys(this.commonMistakes),
            guidanceTriggers: Object.keys(this.guidanceTriggers),
            improvementSuggestions: Object.keys(this.improvementSuggestions)
        };
    }
}

module.exports = TradingUserGuidance;
