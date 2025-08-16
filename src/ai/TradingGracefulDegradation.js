// Trading Graceful Degradation Service
// File: src/ai/TradingGracefulDegradation.js

const logger = require('../core/Logger');
const constants = require('../config/constants');

/**
 * Trading Graceful Degradation Service
 * Provides fallback analysis options when primary methods fail
 */
class TradingGracefulDegradation {
    constructor() {
        // Fallback strategies for different failure types
        this.fallbackStrategies = {
            marketData: {
                primary: 'real_time_data',
                fallbacks: [
                    'cached_data',
                    'previous_close_data',
                    'market_overview',
                    'sector_analysis'
                ]
            },
            analysis: {
                primary: 'full_technical_analysis',
                fallbacks: [
                    'basic_technical_analysis',
                    'price_trend_analysis',
                    'volume_analysis',
                    'market_context'
                ]
            },
            news: {
                primary: 'real_time_news',
                fallbacks: [
                    'recent_news_summary',
                    'market_sentiment',
                    'sector_overview',
                    'economic_context'
                ]
            },
            comparison: {
                primary: 'detailed_comparison',
                fallbacks: [
                    'basic_comparison',
                    'individual_analysis',
                    'sector_comparison',
                    'market_overview'
                ]
            }
        };

        // Degradation levels and their capabilities
        this.degradationLevels = {
            full: {
                level: 'full',
                description: 'Full analysis with all data sources available',
                capabilities: ['real_time_data', 'full_analysis', 'comprehensive_comparison'],
                quality: 'excellent'
            },
            partial: {
                level: 'partial',
                description: 'Partial analysis with some data sources limited',
                capabilities: ['cached_data', 'basic_analysis', 'limited_comparison'],
                quality: 'good'
            },
            basic: {
                level: 'basic',
                description: 'Basic analysis with limited data sources',
                capabilities: ['previous_close', 'trend_analysis', 'market_overview'],
                quality: 'fair'
            },
            minimal: {
                level: 'minimal',
                description: 'Minimal analysis with very limited data',
                capabilities: ['market_context', 'general_insights'],
                quality: 'limited'
            }
        };

        // Fallback data sources
        this.fallbackDataSources = {
            cached_data: {
                name: 'Cached Data',
                reliability: 'high',
                freshness: 'variable',
                availability: 'always',
                description: 'Recently cached market data'
            },
            previous_close: {
                name: 'Previous Close Data',
                reliability: 'high',
                freshness: 'end_of_day',
                availability: 'always',
                description: 'Last available market close data'
            },
            market_overview: {
                name: 'Market Overview',
                reliability: 'medium',
                freshness: 'daily',
                availability: 'always',
                description: 'General market trends and sentiment'
            },
            sector_analysis: {
                name: 'Sector Analysis',
                reliability: 'medium',
                freshness: 'daily',
                availability: 'usually',
                description: 'Sector-level performance and trends'
            }
        };

        // Degradation triggers
        this.degradationTriggers = {
            market_data_unavailable: 'marketData',
            analysis_failed: 'analysis',
            news_unavailable: 'news',
            comparison_failed: 'comparison',
            system_overloaded: 'system',
            network_error: 'network'
        };
    }

    /**
     * Determine degradation level based on available resources
     */
    determineDegradationLevel(availableResources, errorContext) {
        const level = {
            level: 'full',
            reason: 'All resources available',
            capabilities: this.degradationLevels.full.capabilities,
            quality: 'excellent',
            fallbacks: []
        };

        // Check market data availability
        if (!availableResources.marketData) {
            level.level = 'partial';
            level.reason = 'Market data limited';
            level.capabilities = this.degradationLevels.partial.capabilities;
            level.quality = 'good';
            level.fallbacks.push('cached_data');
        }

        // Check analysis capabilities
        if (!availableResources.analysis) {
            level.level = 'basic';
            level.reason = 'Analysis capabilities limited';
            level.capabilities = this.degradationLevels.basic.capabilities;
            level.quality = 'fair';
            level.fallbacks.push('basic_analysis');
        }

        // Check news availability
        if (!availableResources.news) {
            if (level.level === 'full') level.level = 'partial';
            level.reason += ', News limited';
            level.fallbacks.push('market_overview');
        }

        // Check system resources
        if (availableResources.systemOverloaded) {
            level.level = 'basic';
            level.reason = 'System resources limited';
            level.capabilities = this.degradationLevels.basic.capabilities;
            level.quality = 'fair';
        }

        // Update capabilities based on final level
        level.capabilities = this.degradationLevels[level.level].capabilities;
        level.quality = this.degradationLevels[level.level].quality;

        return level;
    }

    /**
     * Get fallback analysis options
     */
    getFallbackAnalysisOptions(failureType, degradationLevel, context) {
        const options = {
            failureType,
            degradationLevel,
            fallbackOptions: [],
            recommendations: [],
            quality: degradationLevel.quality,
            timestamp: new Date().toISOString()
        };

        // Get fallback strategies for the failure type
        const strategies = this.fallbackStrategies[failureType] || this.fallbackStrategies.analysis;
        
        // Filter fallbacks based on degradation level
        const availableFallbacks = strategies.fallbacks.filter(fallback => 
            degradationLevel.capabilities.some(cap => 
                fallback.includes(cap.replace('_', ''))
            )
        );

        options.fallbackOptions = availableFallbacks.map(fallback => ({
            type: fallback,
            description: this.getFallbackDescription(fallback),
            reliability: this.getFallbackReliability(fallback),
            expectedQuality: this.getExpectedQuality(fallback, degradationLevel)
        }));

        // Add recommendations
        options.recommendations = this.getFallbackRecommendations(failureType, degradationLevel, context);

        return options;
    }

    /**
     * Execute fallback analysis
     */
    async executeFallbackAnalysis(fallbackType, context) {
        try {
            logger.info(`Executing fallback analysis: ${fallbackType}`, { context });

            switch (fallbackType) {
                case 'cached_data':
                    return await this.getCachedDataAnalysis(context);
                case 'previous_close_data':
                    return await this.getPreviousCloseAnalysis(context);
                case 'basic_technical_analysis':
                    return await this.getBasicTechnicalAnalysis(context);
                case 'market_overview':
                    return await this.getMarketOverview(context);
                case 'sector_analysis':
                    return await this.getSectorAnalysis(context);
                case 'market_context':
                    return await this.getMarketContext(context);
                default:
                    return await this.getGenericFallback(context);
            }
        } catch (error) {
            logger.error(`Fallback analysis failed: ${fallbackType}`, error);
            return this.getEmergencyFallback(context);
        }
    }

    /**
     * Get cached data analysis
     */
    async getCachedDataAnalysis(context) {
        return {
            type: 'cached_data_analysis',
            data: {
                symbol: context.symbol,
                price: 'Available from cache',
                change: 'Available from cache',
                volume: 'Available from cache',
                timestamp: new Date().toISOString()
            },
            analysis: {
                summary: `Analysis based on cached data for ${context.symbol}`,
                confidence: 'medium',
                limitations: ['Data may not be real-time', 'Use for general trends only'],
                recommendations: [
                    'Check during market hours for real-time data',
                    'Use for general trend analysis',
                    'Consider market context for accuracy'
                ]
            },
            metadata: {
                source: 'cached_data',
                quality: 'good',
                freshness: 'variable'
            }
        };
    }

    /**
     * Get previous close analysis
     */
    async getPreviousCloseAnalysis(context) {
        return {
            type: 'previous_close_analysis',
            data: {
                symbol: context.symbol,
                previousClose: 'Available from last market close',
                dailyRange: 'Available from last market close',
                volume: 'Available from last market close'
            },
            analysis: {
                summary: `Analysis based on previous market close for ${context.symbol}`,
                confidence: 'high',
                limitations: ['Data is from previous close', 'May not reflect current conditions'],
                recommendations: [
                    'Use for trend analysis and support/resistance',
                    'Check current market conditions',
                    'Consider overnight news and pre-market activity'
                ]
            },
            metadata: {
                source: 'previous_close',
                quality: 'good',
                freshness: 'end_of_day'
            }
        };
    }

    /**
     * Get basic technical analysis
     */
    async getBasicTechnicalAnalysis(context) {
        return {
            type: 'basic_technical_analysis',
            analysis: {
                summary: `Basic technical analysis for ${context.symbol}`,
                trends: 'Based on available price data',
                support: 'Estimated from recent price action',
                resistance: 'Estimated from recent price action',
                confidence: 'medium',
                limitations: ['Limited indicator data', 'Basic trend analysis only'],
                recommendations: [
                    'Use for general trend direction',
                    'Combine with fundamental analysis',
                    'Consider market context for confirmation'
                ]
            },
            metadata: {
                source: 'basic_analysis',
                quality: 'fair',
                capabilities: ['trend_analysis', 'basic_support_resistance']
            }
        };
    }

    /**
     * Get market overview
     */
    async getMarketOverview(context) {
        return {
            type: 'market_overview',
            overview: {
                summary: 'General market overview and sentiment',
                marketDirection: 'Based on major indices',
                sectorPerformance: 'Key sector trends',
                volatility: 'Current market volatility levels',
                confidence: 'medium',
                limitations: ['General market view only', 'May not reflect individual stock conditions'],
                recommendations: [
                    'Use for market context',
                    'Combine with individual stock analysis',
                    'Consider sector-specific factors'
                ]
            },
            metadata: {
                source: 'market_overview',
                quality: 'fair',
                capabilities: ['market_sentiment', 'sector_trends', 'volatility_analysis']
            }
        };
    }

    /**
     * Get sector analysis
     */
    async getSectorAnalysis(context) {
        return {
            type: 'sector_analysis',
            analysis: {
                summary: `Sector analysis for ${context.sector || 'relevant sector'}`,
                sectorTrend: 'Overall sector direction',
                keyStocks: 'Major stocks in the sector',
                sectorStrength: 'Relative sector performance',
                confidence: 'medium',
                limitations: ['Sector-level analysis only', 'May not reflect individual stock conditions'],
                recommendations: [
                    'Use for sector context',
                    'Combine with individual stock analysis',
                    'Consider sector rotation patterns'
                ]
            },
            metadata: {
                source: 'sector_analysis',
                quality: 'fair',
                capabilities: ['sector_trends', 'sector_comparison', 'key_stock_analysis']
            }
        };
    }

    /**
     * Get market context
     */
    async getMarketContext(context) {
        return {
            type: 'market_context',
            context: {
                summary: 'General market context and conditions',
                economicFactors: 'Key economic indicators',
                marketSentiment: 'Overall market mood',
                riskFactors: 'Current market risks',
                confidence: 'low',
                limitations: ['Very general information', 'Limited specific insights'],
                recommendations: [
                    'Use for general market understanding',
                    'Combine with specific analysis',
                    'Consider multiple data sources'
                ]
            },
            metadata: {
                source: 'market_context',
                quality: 'limited',
                capabilities: ['general_insights', 'market_awareness']
            }
        };
    }

    /**
     * Get generic fallback
     */
    async getGenericFallback(context) {
        return {
            type: 'generic_fallback',
            message: `I'm experiencing some limitations with ${context.queryType || 'analysis'} right now, but I can still help with basic information.`,
            availableOptions: [
                'Ask for basic price information',
                'Request general market overview',
                'Ask about major indices like SPY or QQQ',
                'Try a simpler question'
            ],
            metadata: {
                source: 'generic_fallback',
                quality: 'limited',
                capabilities: ['basic_guidance', 'alternative_suggestions']
            }
        };
    }

    /**
     * Get emergency fallback
     */
    getEmergencyFallback(context) {
        return {
            type: 'emergency_fallback',
            message: "I'm having trouble providing analysis right now, but I'm here to help. Please try:",
            suggestions: [
                'Asking a simpler question',
                'Waiting a moment and trying again',
                'Asking about a major stock like AAPL or MSFT',
                'Requesting basic market information'
            ],
            metadata: {
                source: 'emergency_fallback',
                quality: 'minimal',
                capabilities: ['basic_guidance']
            }
        };
    }

    /**
     * Get fallback description
     */
    getFallbackDescription(fallbackType) {
        const descriptions = {
            'cached_data': 'Use recently cached market data for analysis',
            'previous_close_data': 'Analyze based on last market close data',
            'basic_technical_analysis': 'Provide basic technical analysis with available data',
            'market_overview': 'Give general market overview and sentiment',
            'sector_analysis': 'Analyze sector-level trends and performance',
            'market_context': 'Provide general market context and conditions'
        };

        return descriptions[fallbackType] || 'Alternative analysis method';
    }

    /**
     * Get fallback reliability
     */
    getFallbackReliability(fallbackType) {
        const reliability = {
            'cached_data': 'high',
            'previous_close_data': 'high',
            'basic_technical_analysis': 'medium',
            'market_overview': 'medium',
            'sector_analysis': 'medium',
            'market_context': 'low'
        };

        return reliability[fallbackType] || 'unknown';
    }

    /**
     * Get expected quality
     */
    getExpectedQuality(fallbackType, degradationLevel) {
        const baseQuality = {
            'cached_data': 'good',
            'previous_close_data': 'good',
            'basic_technical_analysis': 'fair',
            'market_overview': 'fair',
            'sector_analysis': 'fair',
            'market_context': 'limited'
        };

        const base = baseQuality[fallbackType] || 'unknown';
        
        // Adjust quality based on degradation level
        if (degradationLevel.level === 'minimal') {
            return 'limited';
        } else if (degradationLevel.level === 'basic') {
            return base === 'good' ? 'fair' : base;
        }

        return base;
    }

    /**
     * Get fallback recommendations
     */
    getFallbackRecommendations(failureType, degradationLevel, context) {
        const recommendations = [];

        // Add general recommendations
        recommendations.push('Try asking a simpler question while I recover full capabilities');
        recommendations.push('Use the available fallback options for basic analysis');

        // Add failure-specific recommendations
        if (failureType === 'marketData') {
            recommendations.push('Check if markets are open for real-time data');
            recommendations.push('Ask about major stocks and ETFs that have more reliable data');
        }

        if (failureType === 'analysis') {
            recommendations.push('Break down complex analysis into simpler parts');
            recommendations.push('Start with basic price and trend information');
        }

        if (failureType === 'news') {
            recommendations.push('Ask for general market sentiment instead');
            recommendations.push('Focus on technical analysis based on price action');
        }

        // Add quality-based recommendations
        if (degradationLevel.quality === 'limited') {
            recommendations.push('Consider asking during less busy periods');
            recommendations.push('Use basic questions for most reliable results');
        }

        return recommendations;
    }

    /**
     * Check if fallback is available
     */
    isFallbackAvailable(fallbackType, degradationLevel) {
        return degradationLevel.capabilities.some(cap => 
            fallbackType.includes(cap.replace('_', ''))
        );
    }

    /**
     * Get degradation statistics
     */
    getDegradationStats() {
        return {
            degradationLevels: Object.keys(this.degradationLevels),
            fallbackStrategies: Object.keys(this.fallbackStrategies),
            fallbackDataSources: Object.keys(this.fallbackDataSources),
            degradationTriggers: Object.keys(this.degradationTriggers)
        };
    }
}

module.exports = TradingGracefulDegradation;
