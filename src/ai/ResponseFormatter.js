/**
 * Optimized Response Formatter for Conversational Trading Bot
 * Implements conversational depth with progressive disclosure
 */

const { EmbedBuilder } = require('discord.js');

class ResponseFormatter {
    constructor() {
        this.colors = {
            positive: '#00FF00',    // Green for positive
            negative: '#FF0000',    // Red for negative
            neutral: '#0099FF',     // Blue for neutral
            warning: '#FFAA00',     // Orange for warnings
            info: '#9B59B6'        // Purple for info
        };
    }

    /**
     * Format the main response based on orchestration results
     */
    formatMainResponse(orchestrationResult, userQuery) {
        const { symbol, data, insights, suggestions, responseDepth, metadata } = orchestrationResult;
        
        // Create main embed
        const mainEmbed = this.createMainEmbed(symbol, data, insights, responseDepth);
        
        // Add additional embeds based on data availability
        const additionalEmbeds = this.createAdditionalEmbeds(data, responseDepth);
        
        // Add suggestions for progressive disclosure
        const suggestionsEmbed = this.createSuggestionsEmbed(suggestions, responseDepth);
        
        // Combine all embeds
        const allEmbeds = [mainEmbed, ...additionalEmbeds];
        if (suggestionsEmbed) {
            allEmbeds.push(suggestionsEmbed);
        }

        return {
            embeds: allEmbeds,
            metadata: {
                symbol,
                responseDepth,
                dataPoints: metadata.dataPoints,
                processingTime: metadata.processingTime,
                strategy: metadata.strategy
            }
        };
    }

    /**
     * Create the main response embed
     */
    createMainEmbed(symbol, data, insights, responseDepth) {
        const embed = new EmbedBuilder()
            .setTitle(`📊 ${symbol} Market Analysis`)
            .setTimestamp()
            .setFooter({ text: 'TradeFast.AI • NFA - Do your research!' });

        // Set color based on daily performance
        if (data.dailyChange) {
            const change = data.dailyChange.daily_change;
            if (change > 0) {
                embed.setColor(this.colors.positive);
            } else if (change < 0) {
                embed.setColor(this.colors.negative);
            } else {
                embed.setColor(this.colors.neutral);
            }
        } else {
            embed.setColor(this.colors.neutral);
        }

        // Add price and basic info
        if (data.quote) {
            const quote = data.quote.quote;
            embed.addFields(
                { 
                    name: '💰 Current Price', 
                    value: `$${quote.mid_price || quote.ask_price}`, 
                    inline: true 
                },
                { 
                    name: '📈 Bid/Ask', 
                    value: `$${quote.bid_price} / $${quote.ask_price}`, 
                    inline: true 
                },
                { 
                    name: '📊 Spread', 
                    value: `$${quote.spread} (${quote.spread_pct}%)`, 
                    inline: true 
                }
            );
        }

        // Add daily change info
        if (data.dailyChange) {
            const change = data.dailyChange;
            const changeEmoji = change.daily_change >= 0 ? '🟢' : '🔴';
            const changeColor = change.daily_change >= 0 ? this.colors.positive : this.colors.negative;
            
            embed.addFields(
                { 
                    name: '📅 Daily Change', 
                    value: `${changeEmoji} ${change.daily_change >= 0 ? '+' : ''}${change.daily_change}% ($${change.change_dollar})`, 
                    inline: true 
                },
                { 
                    name: '📊 Previous Close', 
                    value: `$${change.previous_close}`, 
                    inline: true 
                },
                { 
                    name: '📈 Session Range', 
                    value: `$${change.current_price}`, 
                    inline: true 
                }
            );
        }

        // Add volume analysis (always included as requested)
        if (data.quote && data.quote.quote) {
            const quote = data.quote.quote;
            const volumeContext = this.getVolumeContext(quote.bid_size, quote.ask_size);
            embed.addFields(
                { 
                    name: '📊 Volume Context', 
                    value: volumeContext, 
                    inline: false 
                }
            );
        }

        // Add key insights
        if (insights && insights.length > 0) {
            const insightsText = insights
                .filter(insight => insight && insight.length > 0)
                .flat()
                .slice(0, 3) // Limit to top 3 insights
                .join('\n');
            
            if (insightsText) {
                embed.addFields({
                    name: '💡 Key Insights',
                    value: insightsText,
                    inline: false
                });
            }
        }

        return embed;
    }

    /**
     * Create additional embeds based on available data
     */
    createAdditionalEmbeds(data, responseDepth) {
        const embeds = [];

        // Technical indicators embed
        if (data.technicalIndicators && responseDepth !== 'CONVERSATIONAL') {
            embeds.push(this.createTechnicalEmbed(data.technicalIndicators));
        }

        // Patterns embed
        if (data.patterns && responseDepth !== 'CONVERSATIONAL') {
            embeds.push(this.createPatternsEmbed(data.patterns));
        }

        // News context embed
        if (data.news && responseDepth !== 'CONVERSATIONAL') {
            embeds.push(this.createNewsEmbed(data.news));
        }

        return embeds;
    }

    /**
     * Create technical indicators embed
     */
    createTechnicalEmbed(technicalData) {
        const embed = new EmbedBuilder()
            .setTitle('📊 Technical Analysis')
            .setColor(this.colors.info)
            .setTimestamp();

        if (technicalData.indicators?.sma) {
            const sma = technicalData.indicators.sma;
            embed.addFields(
                { name: '📈 Moving Averages', value: 'Trend Analysis', inline: false },
                { name: 'SMA 14', value: `$${sma['14']?.toFixed(2) || 'N/A'}`, inline: true },
                { name: 'SMA 50', value: `$${sma['50']?.toFixed(2) || 'N/A'}`, inline: true },
                { name: 'SMA 200', value: `$${sma['200']?.toFixed(2) || 'N/A'}`, inline: true }
            );
        }

        if (technicalData.indicators?.rsi) {
            const rsi = technicalData.indicators.rsi['14'];
            let rsiStatus = 'Neutral';
            if (rsi > 70) rsiStatus = 'Overbought ⚠️';
            else if (rsi < 30) rsiStatus = 'Oversold 💡';
            
            embed.addFields(
                { name: '📊 RSI 14', value: `${rsi?.toFixed(1) || 'N/A'} - ${rsiStatus}`, inline: true }
            );
        }

        if (technicalData.signals) {
            const signals = technicalData.signals;
            embed.addFields(
                { name: '🎯 Trading Signals', value: 'Technical Analysis Summary', inline: false },
                { name: 'Trend', value: signals.trend || 'N/A', inline: true },
                { name: 'Strength', value: signals.strength || 'N/A', inline: true },
                { name: 'Support', value: `$${signals.support_level || 'N/A'}`, inline: true },
                { name: 'Resistance', value: `$${signals.resistance_level || 'N/A'}`, inline: true }
            );
        }

        return embed;
    }

    /**
     * Create patterns embed
     */
    createPatternsEmbed(patternData) {
        const embed = new EmbedBuilder()
            .setTitle('🔍 Pattern Recognition')
            .setColor(this.colors.info)
            .setTimestamp();

        if (patternData.patterns && patternData.patterns.length > 0) {
            const patterns = patternData.patterns.slice(0, 3); // Top 3 patterns
            
            patterns.forEach((pattern, index) => {
                const confidence = Math.round(pattern.confidence * 100);
                const emoji = pattern.signal === 'bullish' ? '🟢' : pattern.signal === 'bearish' ? '🔴' : '⚪';
                
                embed.addFields({
                    name: `${index + 1}. ${pattern.pattern.toUpperCase()} ${emoji}`,
                    value: `**Signal:** ${pattern.signal}\n**Strength:** ${pattern.strength}\n**Confidence:** ${confidence}%\n**Price:** $${pattern.price}`,
                    inline: false
                });
            });

            if (patternData.summary) {
                const summary = patternData.summary;
                embed.addFields({
                    name: '📊 Pattern Summary',
                    value: `**Overall Sentiment:** ${summary.overall_sentiment}\n**Total Patterns:** ${summary.total_patterns}\n**Strongest Signal:** ${summary.strongest_signal}`,
                    inline: false
                });
            }
        }

        return embed;
    }

    /**
     * Create news context embed
     */
    createNewsEmbed(newsData) {
        const embed = new EmbedBuilder()
            .setTitle('📰 Market News Context')
            .setColor(this.colors.info)
            .setTimestamp();

        if (newsData.items && newsData.items.length > 0) {
            const articles = newsData.items.slice(0, 3); // Top 3 articles
            
            articles.forEach((article, index) => {
                const summary = article.summary.length > 100 
                    ? article.summary.substring(0, 100) + '...' 
                    : article.summary;
                
                embed.addFields({
                    name: `${index + 1}. ${article.headline}`,
                    value: `**Source:** ${article.source}\n**Summary:** ${summary}\n**Symbols:** ${article.symbols?.join(', ') || 'N/A'}`,
                    inline: false
                });
            });

            embed.addFields({
                name: '📊 News Summary',
                value: `**Total Articles:** ${newsData.total_count || newsData.items.length}\n**Recent Updates:** Last 24 hours`,
                inline: false
            });
        }

        return embed;
    }

    /**
     * Create suggestions embed for progressive disclosure
     */
    createSuggestionsEmbed(suggestions, responseDepth) {
        if (!suggestions || suggestions.length === 0 || responseDepth === 'COMPREHENSIVE') {
            return null;
        }

        const embed = new EmbedBuilder()
            .setTitle('💡 Explore Further')
            .setDescription('Get deeper insights with these commands:')
            .setColor(this.colors.info)
            .setTimestamp();

        // Add suggestions as fields
        suggestions.forEach((suggestion, index) => {
            embed.addFields({
                name: `💬 ${suggestion}`,
                value: 'Click to expand your analysis',
                inline: false
            });
        });

        // Add context about current response depth
        const depthInfo = this.getDepthInfo(responseDepth);
        embed.addFields({
            name: '📊 Current Analysis Level',
            value: depthInfo,
            inline: false
        });

        return embed;
    }

    /**
     * Get volume context based on bid/ask sizes
     */
    getVolumeContext(bidSize, askSize) {
        if (!bidSize || !askSize) return 'Volume data unavailable';
        
        const ratio = bidSize / askSize;
        
        if (ratio > 1.5) {
            return '🟢 Strong buying pressure (bid size > ask size)';
        } else if (ratio < 0.67) {
            return '🔴 Potential selling pressure (ask size > bid size)';
        } else {
            return '⚪ Balanced order flow';
        }
    }

    /**
     * Get depth information for current response
     */
    getDepthInfo(responseDepth) {
        switch (responseDepth) {
            case 'CONVERSATIONAL':
                return '🟡 **Conversational** - Basic market overview with key insights';
            case 'DETAILED':
                return '🟠 **Detailed** - Technical analysis and pattern recognition included';
            case 'COMPREHENSIVE':
                return '🟢 **Comprehensive** - Full market analysis with all available data';
            default:
                return '⚪ **Standard** - Market data with basic insights';
        }
    }

    /**
     * Format expand response (when user asks for more details)
     */
    formatExpandResponse(orchestrationResult, originalQuery) {
        const { symbol, data, insights, metadata } = orchestrationResult;
        
        const embed = new EmbedBuilder()
            .setTitle(`🔍 ${symbol} - Expanded Analysis`)
            .setDescription('Detailed breakdown of market analysis')
            .setColor(this.colors.info)
            .setTimestamp()
            .setFooter({ text: 'TradeFast.AI • NFA - Do your research!' });

        // Add comprehensive technical analysis
        if (data.technicalIndicators) {
            embed.addFields({
                name: '📊 Technical Deep Dive',
                value: this.formatTechnicalDeepDive(data.technicalIndicators),
                inline: false
            });
        }

        // Add detailed pattern analysis
        if (data.patterns) {
            embed.addFields({
                name: '🔍 Pattern Analysis',
                value: this.formatPatternDeepDive(data.patterns),
                inline: false
            });
        }

        // Add market intelligence
        if (data.quote && data.quote.quote) {
            embed.addFields({
                name: '🧠 Market Intelligence',
                value: this.formatMarketIntelligence(data.quote.quote),
                inline: false
            });
        }

        // Add news impact analysis
        if (data.news) {
            embed.addFields({
                name: '📰 News Impact Analysis',
                value: this.formatNewsImpact(data.news),
                inline: false
            });
        }

        // Add trading recommendations
        embed.addFields({
            name: '💡 Trading Insights',
            value: this.generateTradingInsights(data, insights),
            inline: false
        });

        return {
            embeds: [embed],
            metadata: {
                type: 'expand',
                originalQuery,
                symbol,
                processingTime: metadata.processingTime
            }
        };
    }

    /**
     * Format technical deep dive
     */
    formatTechnicalDeepDive(technicalData) {
        let analysis = '';
        
        if (technicalData.indicators?.sma) {
            const sma = technicalData.indicators.sma;
            analysis += `**Moving Averages:**\n`;
            analysis += `• SMA 14: $${sma['14']?.toFixed(2) || 'N/A'} (short-term trend)\n`;
            analysis += `• SMA 50: $${sma['50']?.toFixed(2) || 'N/A'} (medium-term trend)\n`;
            analysis += `• SMA 200: $${sma['200']?.toFixed(2) || 'N/A'} (long-term trend)\n\n`;
        }

        if (technicalData.indicators?.rsi) {
            const rsi = technicalData.indicators.rsi['14'];
            analysis += `**RSI Analysis:**\n`;
            analysis += `• Current RSI: ${rsi?.toFixed(1) || 'N/A'}\n`;
            if (rsi > 70) analysis += `• Status: Overbought - potential reversal point\n`;
            else if (rsi < 30) analysis += `• Status: Oversold - potential bounce opportunity\n`;
            else analysis += `• Status: Neutral - no extreme conditions\n`;
        }

        return analysis;
    }

    /**
     * Format pattern deep dive
     */
    formatPatternDeepDive(patternData) {
        if (!patternData.patterns || patternData.patterns.length === 0) {
            return 'No significant patterns detected in the analysis period.';
        }

        let analysis = '';
        patternData.patterns.forEach((pattern, index) => {
            const confidence = Math.round(pattern.confidence * 100);
            const emoji = pattern.signal === 'bullish' ? '🟢' : pattern.signal === 'bearish' ? '🔴' : '⚪';
            
            analysis += `**${index + 1}. ${pattern.pattern.toUpperCase()} ${emoji}**\n`;
            analysis += `• Signal: ${pattern.signal}\n`;
            analysis += `• Strength: ${pattern.strength}\n`;
            analysis += `• Confidence: ${confidence}%\n`;
            analysis += `• Price Level: $${pattern.price}\n`;
            analysis += `• Date: ${new Date(pattern.date).toLocaleDateString()}\n\n`;
        });

        return analysis;
    }

    /**
     * Format market intelligence
     */
    formatMarketIntelligence(quoteData) {
        let analysis = '';
        
        if (quoteData.spread) {
            analysis += `**Spread Analysis:**\n`;
            if (quoteData.spread < 0.05) {
                analysis += `• Tight spread ($${quoteData.spread}) indicates excellent liquidity\n`;
            } else if (quoteData.spread < 0.15) {
                analysis += `• Normal spread ($${quoteData.spread}) shows good market conditions\n`;
            } else {
                analysis += `• Wide spread ($${quoteData.spread}) suggests lower liquidity\n`;
            }
        }

        if (quoteData.bid_size && quoteData.ask_size) {
            const ratio = quoteData.bid_size / quoteData.ask_size;
            analysis += `\n**Order Flow:**\n`;
            if (ratio > 1.5) {
                analysis += `• Strong buying pressure (bid size ${ratio.toFixed(2)}x ask size)\n`;
            } else if (ratio < 0.67) {
                analysis += `• Potential selling pressure (ask size ${(1/ratio).toFixed(2)}x bid size)\n`;
            } else {
                analysis += `• Balanced order flow\n`;
            }
        }

        return analysis;
    }

    /**
     * Format news impact analysis
     */
    formatNewsImpact(newsData) {
        if (!newsData.items || newsData.items.length === 0) {
            return 'No recent news available for impact analysis.';
        }

        let analysis = `**Recent News Impact:**\n`;
        const articles = newsData.items.slice(0, 3);
        
        articles.forEach((article, index) => {
            const sentiment = this.analyzeNewsSentiment(article.headline);
            analysis += `• **${index + 1}.** ${article.headline}\n`;
            analysis += `  ${sentiment} | Source: ${article.source}\n\n`;
        });

        return analysis;
    }

    /**
     * Analyze news sentiment from headline
     */
    analyzeNewsSentiment(headline) {
        const lower = headline.toLowerCase();
        
        if (lower.includes('positive') || lower.includes('strong') || lower.includes('beat') || lower.includes('up')) {
            return '🟢 Bullish';
        } else if (lower.includes('negative') || lower.includes('weak') || lower.includes('miss') || lower.includes('down')) {
            return '🔴 Bearish';
        } else {
            return '⚪ Neutral';
        }
    }

    /**
     * Generate trading insights
     */
    generateTradingInsights(data, insights) {
        let tradingInsights = '**Trading Considerations:**\n';
        
        // Add insights from data analysis
        if (insights && insights.length > 0) {
            const flatInsights = insights.flat().filter(i => i && i.length > 0);
            flatInsights.slice(0, 3).forEach(insight => {
                tradingInsights += `• ${insight}\n`;
            });
        }

        // Add technical insights
        if (data.technicalIndicators?.signals) {
            const signals = data.technicalIndicators.signals;
            tradingInsights += `\n**Technical Summary:**\n`;
            tradingInsights += `• Trend: ${signals.trend}\n`;
            tradingInsights += `• Strength: ${signals.strength}\n`;
            if (signals.support_level) tradingInsights += `• Key Support: $${signals.support_level}\n`;
            if (signals.resistance_level) tradingInsights += `• Key Resistance: $${signals.resistance_level}\n`;
        }

        // Add risk management note
        tradingInsights += `\n⚠️ **Risk Management:** Always use stop losses and position size appropriately. This analysis is for informational purposes only.`;

        return tradingInsights;
    }
}

module.exports = ResponseFormatter;
