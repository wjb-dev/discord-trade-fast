// src/ai/tools/discord/discordTools.js
const { DynamicStructuredTool } = require('@langchain/core/tools');
const { z } = require('zod');
const logger = require('../../../core/Logger');
const constants = require('../../../config/constants');

/**
 * Build Discord-specific tools for AI processing
 * @param {Object} opts - Tool options
 * @param {Object} opts.discordClient - Discord client wrapper
 * @param {Object} opts.chatHistoryManager - Chat history manager
 * @param {Object} opts.contextAnalyzer - Context analyzer
 * @returns {Object} - Tools and toolsByName map
 */
function buildDiscordTools(opts = {}) {
    const { discordClient, chatHistoryManager, contextAnalyzer } = opts;
    const tools = [];
    const toolsByName = {};

    // Chat History Tool
    const getChatHistoryTool = new DynamicStructuredTool({
        name: 'get_chat_history',
        description: 'Fetch recent chat history from a Discord channel. Use this when user asks to "expand" or when you need context from recent conversation.',
        schema: z.object({
            channelId: z.string().describe('Discord channel ID where the conversation is happening'),
            messageCount: z.number().optional().default(2).describe('Number of recent messages to fetch (max 20, default 2)'),
            beforeMessageId: z.string().optional().describe('Message ID to fetch messages before (for pagination)')
        }),
        func: async ({ channelId, messageCount = 2, beforeMessageId = null }) => {
            try {
                console.log('🔍 GET_CHAT_HISTORY CALLED');
                logger.info('AI requesting chat history', { channelId, messageCount, beforeMessageId });

                if (!chatHistoryManager) {
                    return JSON.stringify({
                        error: 'service_unavailable',
                        message: 'Chat history service not available'
                    });
                }

                // Get chat history
                const history = chatHistoryManager.getChatHistory(channelId, messageCount);
                
                if (!history || history.length === 0) {
                    return JSON.stringify({
                        error: 'no_history',
                        message: 'No chat history available for this channel'
                    });
                }

                // Format messages for AI consumption
                const formattedHistory = history.map(msg => ({
                    id: msg.id,
                    author: msg.author,
                    content: msg.content,
                    timestamp: msg.timestamp,
                    attachments: msg.attachments || [],
                    embeds: msg.embeds || []
                }));

                const result = {
                    success: true,
                    channelId,
                    messageCount: formattedHistory.length,
                    messages: formattedHistory,
                    fetchedAt: new Date().toISOString()
                };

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
        }
    });

    tools.push(getChatHistoryTool);
    toolsByName['get_chat_history'] = getChatHistoryTool;

    // Channel Context Tool
    const getChannelContextTool = new DynamicStructuredTool({
        name: 'get_channel_context',
        description: 'Get analyzed context from recent channel conversation including sentiment, tickers discussed, topics, etc.',
        schema: z.object({
            channelId: z.string().describe('Discord channel ID to analyze'),
            lookbackMessages: z.number().optional().default(10).describe('Number of recent messages to analyze for context')
        }),
        func: async ({ channelId, lookbackMessages = 10 }) => {
            try {
                logger.info('AI requesting channel context', { channelId, lookbackMessages });

                // Get stored chat history from ChatHistoryManager
                const recentMessages = chatHistoryManager.getChatHistory(channelId, constants.MEMORY_OPTIMIZATION.MAX_CHANNELS_NORMAL);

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
        }
    });

    tools.push(getChannelContextTool);
    toolsByName['get_channel_context'] = getChannelContextTool;

    // User Activity Tool
    const getUserActivityTool = new DynamicStructuredTool({
        name: 'get_user_activity',
        description: 'Get recent activity information for a specific user in the channel',
        schema: z.object({
            channelId: z.string().describe('Discord channel ID to analyze'),
            userId: z.string().describe('Discord user ID to get activity for'),
            timeWindow: z.string().optional().default('1h').describe('Time window to analyze (e.g., "1h", "6h", "1d")')
        }),
        func: async ({ channelId, userId, timeWindow = '1h' }) => {
            try {
                logger.info('AI requesting user activity', { channelId, userId, timeWindow });

                const recentMessages = chatHistoryManager.getChatHistory(channelId, constants.MEMORY_OPTIMIZATION.MAX_CHANNELS_NORMAL);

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
                    timeWindow,
                    timeWindowMs,
                    cutoff: new Date(cutoff).toISOString(),
                    messages: userMessages.map(msg => ({
                        id: msg.id,
                        content: msg.content,
                        timestamp: msg.timestamp,
                        attachments: msg.attachments || []
                    }))
                };

                return JSON.stringify({
                    success: true,
                    userId,
                    channelId,
                    activity
                });

            } catch (error) {
                logger.error('Failed to get user activity for AI:', error);
                return JSON.stringify({
                    error: 'analysis_failed',
                    message: 'Failed to analyze user activity',
                    detail: error.message
                });
            }
        }
    });

    tools.push(getUserActivityTool);
    toolsByName['get_user_activity'] = getUserActivityTool;

    // Channel Stats Tool
    const getChannelStatsTool = new DynamicStructuredTool({
        name: 'get_channel_stats',
        description: 'Get comprehensive statistics and analysis for a Discord channel',
        schema: z.object({
            channelId: z.string().describe('Discord channel ID to get stats for')
        }),
        func: async ({ channelId }) => {
            try {
                logger.info('AI requesting channel stats', { channelId });

                if (!chatHistoryManager || !contextAnalyzer) {
                    return JSON.stringify({
                        error: 'service_unavailable',
                        message: 'Required services not available'
                    });
                }

                const recentMessages = chatHistoryManager.getChatHistory(channelId, constants.MEMORY_OPTIMIZATION.MAX_CHANNELS_NORMAL);
                const contextAnalysis = contextAnalyzer?.analyzeMessageContext(recentMessages) || {};

                const stats = {
                    channelId,
                    totalMessages: recentMessages.length,
                    uniqueUsers: new Set(recentMessages.map(m => m.author)).size,
                    timeRange: {
                        first: recentMessages[0]?.timestamp,
                        last: recentMessages[recentMessages.length - 1]?.timestamp
                    },
                    context: contextAnalysis,
                    analyzedAt: new Date().toISOString()
                };

                return JSON.stringify({
                    success: true,
                    stats
                });

            } catch (error) {
                logger.error('Failed to get channel stats for AI:', error);
                return JSON.stringify({
                    error: 'analysis_failed',
                    message: 'Failed to get channel stats',
                    detail: error.message
                });
            }
        }
    });

    tools.push(getChannelStatsTool);
    toolsByName['get_channel_stats'] = getChannelStatsTool;

    return { tools, toolsByName };
}

/**
 * Parse time window string into milliseconds
 * @param {string} timeWindow - Time window string (e.g., "1h", "30m", "2d")
 * @returns {number} - Time in milliseconds
 */
function parseTimeWindow(timeWindow) {
    const match = timeWindow.match(/^(\d+)([smhd])$/);
    if (!match) return constants.TIME.ONE_HOUR; // Default 1 hour

    const value = parseInt(match[1]);
    const unit = match[2];

    const timeUnits = {
        's': constants.TIME.ONE_SECOND,
        'm': constants.TIME.ONE_MINUTE,
        'h': constants.TIME.ONE_HOUR,
        'd': constants.TIME.ONE_DAY
    };

    return value * (timeUnits[unit] || constants.TIME.ONE_HOUR);
}

module.exports = { buildDiscordTools };