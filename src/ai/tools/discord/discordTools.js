// src/ai/tools/discordTools.js
const { tool } = require('@langchain/core/tools');
const { z } = require('zod');
const logger = require('../../../core/Logger');

/**
 * Build Discord-related tools for the AI model
 * @param {Object} deps - Dependencies
 * @param {import('../../../discord/DiscordClient')} deps.discordClient - Discord client
 * @param {import('../../../trading/ChatHistoryManager')} deps.chatHistoryManager - Chat history manager
 * @param {import('../../../trading/ContextAnalyzer')} deps.contextAnalyzer - Context analyzer
 * @returns {Object} - Tools and tool map
 */
function buildDiscordTools(deps = {}) {
    const { discordClient, chatHistoryManager, contextAnalyzer } = deps;

    if (!discordClient || !chatHistoryManager) {
        logger.warn('Discord tools not available - missing dependencies');
        return { tools: [], toolsByName: {} };
    }

    const tools = [];
    const toolsByName = {};

    // Chat History Tool
    // REPLACE your getChatHistoryTool in discordTools.js with this fixed version:

    const getChatHistoryTool = tool(
        async ({ channelId, messageCount = 2, beforeMessageId = null }) => {
            try {
                console.log('🔍 GET_CHAT_HISTORY CALLED');
                console.log('Args:', { channelId, messageCount, beforeMessageId });

                logger.info('AI requesting chat history', { channelId, messageCount, beforeMessageId });

                // Get the Discord channel
                const channel = discordClient.getChannel(channelId);
                if (!channel) {
                    console.error('❌ Channel not found:', channelId);
                    return JSON.stringify({
                        error: 'channel_not_found',
                        message: `Channel ${channelId} not found or not accessible`
                    });
                }

                console.log('✅ Channel found:', channel.name);

                // Fetch recent messages - get more to account for filtering
                const fetchOptions = {
                    limit: Math.min(messageCount + 10, 30), // Fetch extra to account for filtering
                };

                if (beforeMessageId) {
                    fetchOptions.before = beforeMessageId;
                }

                console.log('🔍 Fetch options:', fetchOptions);

                const messagesCollection = await channel.messages.fetch(fetchOptions);
                console.log('📖 Raw messages fetched:', {
                    size: messagesCollection.size
                });

                // FIXED: Include bot messages AND extract embed content
                const messagesArray = Array.from(messagesCollection.values())
                    .filter(msg => {
                        // Include user messages AND this bot's messages, exclude other bots and system messages
                        return !msg.system && (!msg.author.bot || msg.author.id === discordClient.user?.id);
                    })
                    .sort((a, b) => a.createdTimestamp - b.createdTimestamp)
                    .slice(-messageCount); // Take the most recent N messages

                console.log('📖 Filtered and sorted messages:', {
                    count: messagesArray.length,
                    messages: messagesArray.map(m => ({
                        id: m.id,
                        author: m.author.username,
                        contentLength: m.content.length,
                        embedCount: m.embeds?.length || 0,
                        isBot: m.author.bot
                    }))
                });

                // FIXED: Extract content from embeds when message.content is empty
                const formattedMessages = messagesArray.map(msg => {
                    let content = msg.content;

                    // If content is empty but there are embeds, extract from embed
                    if (!content && msg.embeds && msg.embeds.length > 0) {
                        const embed = msg.embeds[0];
                        if (embed.description) {
                            content = embed.description;
                            console.log(`📖 Extracted embed content for ${msg.author.username}:`, content.substring(0, 100) + '...');
                        } else if (embed.title) {
                            content = embed.title;
                        } else if (embed.fields && embed.fields.length > 0) {
                            content = embed.fields.map(f => `${f.name}: ${f.value}`).join('\n');
                        }
                    }

                    return {
                        id: msg.id,
                        author: msg.author.username,
                        content: content || '[No content]',
                        timestamp: msg.createdAt.toISOString(),
                        createdAt: msg.createdTimestamp,
                        isBot: msg.author.bot,
                        hadEmbeds: (msg.embeds?.length || 0) > 0
                    };
                });

                // Check if we have the AAPL conversation
                const conversationText = formattedMessages.map(m => m.content).join(' ');
                const hasAAPL = /AAPL|Apple/i.test(conversationText);
                const hasStockTalk = /\$[A-Z]{2,5}|price|stock|analysis|closed|support|resistance/i.test(conversationText);

                console.log('📖 Conversation analysis:', {
                    messageCount: formattedMessages.length,
                    hasAAPL,
                    hasStockTalk,
                    conversationPreview: conversationText.substring(0, 300) + '...',
                    messagesWithContent: formattedMessages.filter(m => m.content !== '[No content]').length
                });

                const result = {
                    success: true,
                    messages: formattedMessages,
                    channel: {
                        id: channel.id,
                        name: channel.name
                    },
                    fetchedAt: new Date().toISOString(),
                    analysis: {
                        hasAAPL,
                        hasStockTalk,
                        messageCount: formattedMessages.length,
                        contentExtracted: formattedMessages.filter(m => m.hadEmbeds).length
                    }
                };

                console.log('✅ Final result:', {
                    success: result.success,
                    messageCount: result.messages.length,
                    analysis: result.analysis
                });

                return JSON.stringify(result);

            } catch (error) {
                console.error('❌ GET_CHAT_HISTORY ERROR:', error);
                logger.error('Failed to fetch chat history for AI:', error);
                return JSON.stringify({
                    error: 'fetch_failed',
                    message: 'Failed to fetch chat history',
                    detail: error.message
                });
            }
        },
        {
            name: 'get_chat_history',
            description: 'Fetch recent chat history from a Discord channel. Use this when user asks to "expand" or when you need context from recent conversation.',
            schema: z.object({
                channelId: z.string().describe('Discord channel ID where the conversation is happening'),
                messageCount: z.number().optional().default(2).describe('Number of recent messages to fetch (max 20, default 2)'),
                beforeMessageId: z.string().optional().describe('Message ID to fetch messages before (for pagination)')
            })
        }
    );

    tools.push(getChatHistoryTool);
    toolsByName['get_chat_history'] = getChatHistoryTool;

    // Channel Context Tool
    const getChannelContextTool = tool(
        async ({ channelId, lookbackMessages = 10 }) => {
            try {
                logger.info('AI requesting channel context', { channelId, lookbackMessages });

                // Get stored chat history from ChatHistoryManager
                const recentMessages = chatHistoryManager.getChatHistory(channelId, lookbackMessages);

                if (recentMessages.length === 0) {
                    return JSON.stringify({
                        error: 'no_history',
                        message: 'No chat history available for this channel'
                    });
                }

                // Analyze context using ContextAnalyzer
                const contextAnalysis = contextAnalyzer?.analyzeMessageContext(recentMessages) || {};

                return JSON.stringify({
                    success: true,
                    context: contextAnalysis,
                    messageCount: recentMessages.length,
                    channel: channelId,
                    analyzedAt: new Date().toISOString()
                });

            } catch (error) {
                logger.error('Failed to get channel context for AI:', error);
                return JSON.stringify({
                    error: 'analysis_failed',
                    message: 'Failed to analyze channel context',
                    detail: error.message
                });
            }
        },
        {
            name: 'get_channel_context',
            description: 'Get analyzed context from recent channel conversation including sentiment, tickers discussed, topics, etc.',
            schema: z.object({
                channelId: z.string().describe('Discord channel ID to analyze'),
                lookbackMessages: z.number().optional().default(10).describe('Number of recent messages to analyze for context')
            })
        }
    );

    tools.push(getChannelContextTool);
    toolsByName['get_channel_context'] = getChannelContextTool;

    // User Activity Tool
    const getUserActivityTool = tool(
        async ({ channelId, userId, timeWindow = '1h' }) => {
            try {
                logger.info('AI requesting user activity', { channelId, userId, timeWindow });

                const recentMessages = chatHistoryManager.getChatHistory(channelId, 50);

                // Parse time window
                const timeWindowMs = parseTimeWindow(timeWindow);
                const cutoff = Date.now() - timeWindowMs;

                // Filter messages by user and time
                const userMessages = recentMessages.filter(msg =>
                    msg.author === userId &&
                    msg.timestamp > cutoff
                );

                // Analyze user's recent activity
                const activity = {
                    messageCount: userMessages.length,
                    recentMessages: userMessages.slice(-5).map(msg => ({
                        content: msg.content.substring(0, 100), // Truncate for privacy
                        timestamp: msg.timestamp
                    })),
                    timeWindow,
                    active: userMessages.length > 0
                };

                return JSON.stringify({
                    success: true,
                    activity,
                    analyzedAt: new Date().toISOString()
                });

            } catch (error) {
                logger.error('Failed to get user activity for AI:', error);
                return JSON.stringify({
                    error: 'activity_failed',
                    message: 'Failed to analyze user activity',
                    detail: error.message
                });
            }
        },
        {
            name: 'get_user_activity',
            description: 'Get recent activity information for a specific user in the channel',
            schema: z.object({
                channelId: z.string().describe('Discord channel ID'),
                userId: z.string().describe('Discord user ID or username'),
                timeWindow: z.string().optional().default('1h').describe('Time window for activity (e.g., "1h", "30m", "1d")')
            })
        }
    );

    tools.push(getUserActivityTool);
    toolsByName['get_user_activity'] = getUserActivityTool;

    // Channel Stats Tool
    const getChannelStatsTool = tool(
        async ({ channelId }) => {
            try {
                logger.info('AI requesting channel stats', { channelId });

                const channel = discordClient.getChannel(channelId);
                if (!channel) {
                    return JSON.stringify({
                        error: 'channel_not_found',
                        message: `Channel ${channelId} not found`
                    });
                }

                const recentMessages = chatHistoryManager.getChatHistory(channelId, 100);
                const contextAnalysis = contextAnalyzer?.analyzeMessageContext(recentMessages) || {};

                const stats = {
                    channel: {
                        id: channel.id,
                        name: channel.name,
                        type: channel.type
                    },
                    activity: {
                        recentMessageCount: recentMessages.length,
                        participantCount: contextAnalysis.participantCount || 0,
                        activityLevel: contextAnalysis.activityLevel || 'low'
                    },
                    trading: {
                        tickersDiscussed: contextAnalysis.tickers || [],
                        overallSentiment: contextAnalysis.overallSentiment || 'neutral',
                        dominantTopic: contextAnalysis.dominantTopic || 'general'
                    }
                };

                return JSON.stringify({
                    success: true,
                    stats,
                    analyzedAt: new Date().toISOString()
                });

            } catch (error) {
                logger.error('Failed to get channel stats for AI:', error);
                return JSON.stringify({
                    error: 'stats_failed',
                    message: 'Failed to get channel statistics',
                    detail: error.message
                });
            }
        },
        {
            name: 'get_channel_stats',
            description: 'Get comprehensive statistics and analysis for a Discord channel',
            schema: z.object({
                channelId: z.string().describe('Discord channel ID to analyze')
            })
        }
    );

    tools.push(getChannelStatsTool);
    toolsByName['get_channel_stats'] = getChannelStatsTool;

    logger.info('Discord tools initialized', {
        toolCount: tools.length,
        tools: tools.map(t => t.name)
    });

    return { tools, toolsByName };
}

/**
 * Parse time window string to milliseconds
 * @param {string} timeWindow - Time window (e.g., "1h", "30m", "1d")
 * @returns {number} - Milliseconds
 */
function parseTimeWindow(timeWindow) {
    const match = timeWindow.match(/^(\d+)([smhd])$/);
    if (!match) return 3600000; // Default 1 hour

    const value = parseInt(match[1]);
    const unit = match[2];

    const multipliers = {
        's': 1000,
        'm': 60 * 1000,
        'h': 60 * 60 * 1000,
        'd': 24 * 60 * 60 * 1000
    };

    return value * (multipliers[unit] || 3600000);
}

module.exports = { buildDiscordTools };