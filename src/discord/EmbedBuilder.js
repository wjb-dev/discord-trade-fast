// src/discord/EmbedBuilder.js
const { EmbedBuilder } = require('discord.js');
const config = require('../config');

class TradingEmbedBuilder {
    constructor(discordClient) {
        this.client = discordClient;
        this.colors = {
            brief: 0x00AE86,
            detailed: 0x0099E1,
            expanded: 0x0099E1,
            insight: 0xFF9500,
            alert: 0xFF4444,
            success: 0x00FF00,
            error: 0xFF0000,
            warning: 0xFFA500,
            info: 0x0099E1,
            analysis: 0x9B59B6
        };
    }

    /**
     * Create a basic embed
     * @param {string} title - Embed title
     * @param {string} description - Embed description
     * @param {number} color - Embed color
     * @returns {EmbedBuilder} - Discord embed
     */
    createBasicEmbed(title, description, color = this.colors.info) {
        const sanitizedDescription = this.sanitizeContent(description);

        // Validate description is not empty
        if (!sanitizedDescription || sanitizedDescription.trim().length === 0) {
            console.warn('Empty description provided to createBasicEmbed, using fallback');
            description = "No content available.";
        }

        const embed = new EmbedBuilder()
            .setDescription(sanitizedDescription || "No content available.")
            .setColor(color)
            .setTimestamp();

        if (title) {
            embed.setTitle(this.sanitizeContent(title));
        }

        embed.setFooter({
            text: 'Trading Bot | Not Financial Advice',
            iconURL: this.client?.user?.displayAvatarURL()
        });

        return embed;
    }

    /**
     * Create contextual embed with enhanced styling
     * @param {string} content - Main content
     * @param {string} type - Embed type (brief, detailed, expanded, etc.)
     * @param {Object} context - Request context
     * @param {Object} chatContext - Chat analysis context
     * @returns {EmbedBuilder} - Discord embed
     */
    createContextualEmbed(content, type = 'brief', context = {}, chatContext = {}) {
        // Validate content before processing
        if (!content || typeof content !== 'string' || content.trim().length === 0) {
            console.warn('Empty or invalid content provided to createContextualEmbed:', {
                content: content?.substring(0, 50),
                type,
                hasContent: !!content
            });

            // Return a fallback embed instead of throwing an error
            return this.createBasicEmbed(
                '🤔 No Response Generated',
                "I couldn't generate a meaningful response to that. Could you try rephrasing your question?",
                this.colors.warning
            );
        }

        let title = null;
        let description = this.sanitizeContent(content);

        // Double-check after sanitization
        if (!description || description.trim().length === 0) {
            console.warn('Content became empty after sanitization');
            description = "Response was filtered or empty.";
        }

        // Set title based on type
        switch(type) {
            case 'expanded':
            case 'detailed':
                title = '📊 Detailed Analysis';
                break;
            case 'insight':
                title = '💡 Market Insight';
                break;
            case 'alert':
                title = '⚠️ Market Alert';
                break;
            case 'analysis':
                title = '📈 Trading Analysis';
                break;
            default:
                break;
        }

        const embed = new EmbedBuilder()
            .setDescription(description)
            .setColor(this.colors[type] || this.colors.info)
            .setTimestamp();

        if (title) {
            embed.setTitle(title);
        }

        // Add context fields for detailed embeds
        if (type === 'expanded' || type === 'detailed') {
            const fields = this.buildContextFields(chatContext);
            if (fields.length > 0) {
                embed.addFields(fields);
            }
        }

        // Set appropriate footer
        const footerText = type === 'expanded' || type === 'detailed' ?
            'Detailed Analysis | NFA' :
            'Trading Buddy | NFA';

        embed.setFooter({
            text: footerText,
            iconURL: this.client?.user?.displayAvatarURL()
        });

        return embed;
    }

    /**
     * Create error embed
     * @param {string} message - Error message
     * @returns {EmbedBuilder} - Error embed
     */
    createErrorEmbed(message) {
        return this.createBasicEmbed('❌ Error', message, this.colors.error);
    }

    /**
     * Create success embed
     * @param {string} title - Success title
     * @param {string} message - Success message
     * @returns {EmbedBuilder} - Success embed
     */
    createSuccessEmbed(title, message) {
        return this.createBasicEmbed(`✅ ${title}`, message, this.colors.success);
    }

    /**
     * Create warning embed
     * @param {string} message - Warning message
     * @returns {EmbedBuilder} - Warning embed
     */
    createWarningEmbed(message) {
        return this.createBasicEmbed('⚠️ Warning', message, this.colors.warning);
    }

    /**
     * Create help embed
     * @param {string} botUsername - Bot's username
     * @param {string} prefix - Command prefix
     * @returns {EmbedBuilder} - Help embed
     */
    createHelpEmbed(botUsername, prefix) {
        const helpContent = `**Usage:**
        • Mention me: \`@${botUsername} analyze AAPL\`
        • Use prefix: \`${prefix}market trends today\`
        • Natural chat: "What do you think about $TSLA?"
        • Slash commands: \`/analyze symbol:TSLA\`
        
        **Available Commands:**
        • \`/analyze\` - Analyze trading symbols
        • \`/portfolio\` - Portfolio management advice
        • \`/market\` - Market analysis and trends
        • \`/risk\` - Risk analysis for trades
        • \`/insights\` - Analyze recent chat discussions
        
        **Enhanced Features:**
        • Brief responses with "expand" option
        • Context-aware from recent chat
        • Natural conversation triggers
        • Periodic market insights
        
        **Examples:**
        • "What's the outlook for Bitcoin?"
        • "Thoughts on $AAPL earnings?"
        • "expand" (after any brief response)
        
        ⚠️ **Disclaimer:** This is not financial advice. Always do your own research.`;

        return this.createBasicEmbed('🤖 Trading Bot Help', helpContent);
    }

    /**
     * Create insights header embed
     * @param {string} channelName - Channel name
     * @param {Object} metadata - Insights metadata
     * @param {string} requestedBy - User who requested insights
     * @returns {EmbedBuilder} - Insights header embed
     */
    createInsightsHeaderEmbed(channelName, metadata, requestedBy) {
        const content = `**Channel:** #${channelName}
        **Messages Analyzed:** ${metadata.messagesAnalyzed}
        **Participants:** ${metadata.participants}
        **Requested by:** ${requestedBy}`;

        return this.createBasicEmbed('🧠 Chat Insights Analysis', content, this.colors.analysis);
    }

    /**
     * Create disclaimer embed
     * @returns {EmbedBuilder} - Disclaimer embed
     */
    createDisclaimerEmbed() {
        const content = 'This analysis is based on community discussion and AI interpretation. ' +
            'It should not be considered as financial advice. Always conduct your own research ' +
            'and consult with qualified financial advisors before making investment decisions.';

        return this.createBasicEmbed('⚠️ Important Disclaimer', content, this.colors.warning);
    }

    /**
     * Build context fields for detailed embeds
     * @param {Object} chatContext - Chat analysis context
     * @returns {Array} - Array of embed fields
     */
    buildContextFields(chatContext) {
        const fields = [];

        if (chatContext.tickers?.length) {
            fields.push({
                name: '📈 Recently Discussed',
                value: chatContext.tickers.slice(0, 5).join(' '),
                inline: true
            });
        }

        if (chatContext.overallSentiment && chatContext.overallSentiment !== 'neutral') {
            const sentimentEmoji = chatContext.overallSentiment === 'bullish' ? '🐂' :
                chatContext.overallSentiment === 'bearish' ? '🐻' : '🔄';

            fields.push({
                name: `${sentimentEmoji} Chat Sentiment`,
                value: chatContext.overallSentiment.charAt(0).toUpperCase() + chatContext.overallSentiment.slice(1),
                inline: true
            });
        }

        if (chatContext.topics?.length) {
            fields.push({
                name: '💭 Key Topics',
                value: Array.from(chatContext.topics).slice(0, 3).join(', '),
                inline: true
            });
        }

        return fields;
    }

    /**
     * Create rate limit embed
     * @param {Object} limitInfo - Rate limit information
     * @returns {EmbedBuilder} - Rate limit embed
     */
    createRateLimitEmbed(limitInfo) {
        let message;

        if (limitInfo.reason === 'cooldown') {
            message = `Please wait ${limitInfo.waitTime} seconds before your next command.`;
        } else if (limitInfo.reason === 'rate_limit') {
            message = 'Rate limit exceeded. Please wait before making another request.';
        } else {
            message = 'Request limit reached. Please try again later.';
        }

        return this.createErrorEmbed(message);
    }

    /**
     * Sanitize content to prevent mentions and malicious content
     * @param {string} content - Content to sanitize
     * @returns {string} - Sanitized content
     */
    sanitizeContent(content) {
        if (!content || typeof content !== 'string') return '';

        const sanitized = content
            .replace(/@everyone/g, '@\u200beveryone')
            .replace(/@here/g, '@\u200bhere')
            .replace(/<@[!&]?\d+>/g, '[mention]') // Remove user/role mentions
            .substring(0, 4096); // Discord embed description limit

        return sanitized.trim();
    }

    /**
     * Split long content into multiple embeds
     * @param {string} content - Content to split
     * @param {string} type - Embed type
     * @param {Object} context - Request context
     * @param {Object} chatContext - Chat context
     * @param {number} maxLength - Maximum length per embed
     * @returns {Array} - Array of embeds
     */
    createMultipleEmbeds(content, type = 'detailed', context = {}, chatContext = {}, maxLength = 4000) {
        // Early validation for empty content
        if (!content || typeof content !== 'string' || content.trim().length === 0) {
            console.warn('Empty content provided to createMultipleEmbeds:', {
                content: content?.substring(0, 50),
                type,
                hasContent: !!content
            });
            // Return empty array so handleSuccessfulResponse can handle it properly
            return [];
        }

        const chunks = this.splitContent(content, maxLength);

        // Filter out any empty chunks
        const validChunks = chunks.filter(chunk => chunk && chunk.trim().length > 0);

        if (validChunks.length === 0) {
            console.warn('All chunks were empty after splitting content');
            return [];
        }

        const embeds = [];

        for (let i = 0; i < validChunks.length; i++) {
            const embed = this.createContextualEmbed(validChunks[i], type, context, chatContext);

            if (validChunks.length > 1) {
                const currentTitle = embed.data.title || 'Analysis';
                embed.setTitle(`${currentTitle} (${i + 1}/${validChunks.length})`);
            }

            embeds.push(embed);
        }

        return embeds;
    }

    /**
     * Split content into chunks
     * @param {string} content - Content to split
     * @param {number} maxLength - Maximum length per chunk
     * @returns {Array} - Array of content chunks
     */
    splitContent(content, maxLength = 4000) {
        if (!content || typeof content !== 'string') return [];
        if (content.length <= maxLength) return [content];

        const chunks = [];
        let currentChunk = '';
        const sentences = content.split(/(?<=[.!?])\s+/);

        for (const sentence of sentences) {
            if (!sentence || sentence.trim().length === 0) continue; // Skip empty sentences

            if ((currentChunk + sentence).length <= maxLength) {
                currentChunk += (currentChunk ? ' ' : '') + sentence;
            } else {
                if (currentChunk.trim()) chunks.push(currentChunk.trim());
                currentChunk = sentence;
            }
        }

        if (currentChunk.trim()) chunks.push(currentChunk.trim());

        // Filter out any empty chunks
        return chunks.filter(chunk => chunk && chunk.trim().length > 0);
    }
}

module.exports = TradingEmbedBuilder;