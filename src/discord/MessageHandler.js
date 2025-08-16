// Clean final MessageHandler.js with fetchChannelHistory integration

const config = require('../config');
const logger = require('../core/Logger');

class MessageHandler {
    constructor(discordClient, rateLimitManager, chatHistoryManager, queryBatcher, embedBuilder) {
        this.client = discordClient;
        this.rateLimitManager = rateLimitManager;
        this.chatHistoryManager = chatHistoryManager;
        this.queryBatcher = queryBatcher;
        this.embedBuilder = embedBuilder;

        this.discordConfig = config.getDiscordConfig();
        this.chatConfig = config.getChatConfig();

        this.messageCount = 0;
        this.errorCount = 0;

        // Famous trading quotes for random selection
        this.tradingQuotes = [
            "The stock market is a device for transferring money from the impatient to the patient. - Warren Buffett",
            "In the short run, the market is a voting machine, but in the long run, it is a weighing machine. - Benjamin Graham",
            "The individual investor should act consistently as an investor and not as a speculator. - John C. Bogle",
            "Risk comes from not knowing what you're doing. - Warren Buffett",
            "The four most dangerous words in investing are: 'This time it's different.' - Sir John Templeton",
            "Time is your friend; impulse is your enemy. - John C. Bogle",
            "The market can stay irrational longer than you can stay solvent. - John Maynard Keynes",
            "Be fearful when others are greedy, and greedy when others are fearful. - Warren Buffett",
            "The best investment you can make is in yourself. - Warren Buffett",
            "Price is what you pay. Value is what you get. - Warren Buffett",
            "Diversification is protection against ignorance. - Warren Buffett",
            "The stock market is filled with individuals who know the price of everything, but the value of nothing. - Philip Fisher",
            "The most important quality for an investor is temperament, not intellect. - Warren Buffett",
            "It's not whether you're right or wrong that's important, but how much money you make when you're right and how much you lose when you're wrong. - George Soros",
            "The best way to measure your investing success is not by whether you're beating the market but by whether you've put in place a financial plan and a behavioral discipline that are likely to get you where you want to go. - Benjamin Graham",
            "Markets are never wrong - opinions are. - Jesse Livermore",
            "The goal of a successful trader is to make the best trades. Money is secondary. - Alexander Elder",
            "Trading is not about being right or wrong. It's about being profitable. - Unknown",
            "The market is always right. The trader is always wrong. - Unknown",
            "Success in trading is not about being right all the time, it's about being profitable over time. - Unknown"
        ];
    }

    /**
     * Handle incoming Discord message
     * @param {Object} message - Discord message object
     */
    async handleMessage(message) {
        const channelId = message.channel.id;

        try {
            // Store all non-bot messages for context
            if (!message.author.bot && !message.system) {
                this.chatHistoryManager.storeMessage(channelId, message);
            }

            // Don't process bot/system messages
            if (message.author.bot || message.system) return;

            const content = message.content.toLowerCase().trim();

            // Handle expand requests FIRST using fetchChannelHistory
            if (await this.handleExpandRequest(message, content)) {
                return;
            }

            // Check if message should trigger bot response
            const shouldRespond = await this.shouldRespondToMessage(message);

            // If this is a reply, verify it's actually to a bot message
            if (shouldRespond.trigger === 'reply') {
                const isActuallyReplyToBot = await this.isReplyToBotMessage(message.reference.messageId, message.channel);
                if (!isActuallyReplyToBot) {
                    // Not a reply to bot, treat as casual trigger instead
                    shouldRespond.trigger = 'casual';
                }
            }

            if (!shouldRespond.respond) {
                // Maybe generate periodic insights
                if (shouldRespond.checkInsights && Math.random() < this.chatConfig.insightChance) {
                    await this.generatePeriodicInsight(message.channel);
                }
                return;
            }

            // Permission and channel checks
            if (!this.isAllowedChannel(channelId)) {
                await message.reply({
                    embeds: [this.embedBuilder.createErrorEmbed('This bot is not allowed in this channel.')]
                });
                return;
            }

            // Rate limiting checks
            const rateLimitResult = this.rateLimitManager.canMakeRequest(message.author.id);
            if (!rateLimitResult.allowed) {
                await message.reply({
                    embeds: [this.embedBuilder.createRateLimitEmbed(rateLimitResult)]
                });
                return;
            }

            // Extract and process query
            let query = this.extractQuery(message, shouldRespond.trigger);

            if (!query) {
                await this.sendHelpMessage(message);
                return;
            }

            // Show typing indicator
            await message.channel.sendTyping();

            // Send immediate thinking message for longer operations (always as reply to user)
            let thinkingMessage = null;
            const thinkingText = this.generateThinkingText(query);
            
            // Create a rich thinking embed
            const thinkingEmbed = this.embedBuilder.createBasicEmbed(
                '🔄 TradeFast is thinking...',
                thinkingText,
                0x0099ff // Blue color for thinking
            );
            
            // Add a subtle footer
            thinkingEmbed.setFooter({ 
                text: 'Processing your request...',
                iconURL: this.client.user.displayAvatarURL()
            });
            
            // Add timestamp
            thinkingEmbed.setTimestamp();
            
            thinkingMessage = await message.reply({ embeds: [thinkingEmbed] });

            // Process with AI
            const context = {
                user: message.author.username,
                channel: message.channel.name,
                guild: message.guild?.name,
                timestamp: message.createdAt.toISOString(),
                messageType: shouldRespond.trigger,
                trigger: shouldRespond.trigger,
                query: query
            };

            const chatContext = this.chatHistoryManager.analyzeRecentChat(message.channel.id);

            console.log("CHAT CONTEXT::" + chatContext)

            await this.processAIQuery(message, query, context, chatContext, thinkingMessage);

        } catch (error) {
            this.errorCount++;
            logger.error('Message handling error:', error);
            await this.sendErrorMessage(message);
        }
    }

    /**
     * Handle expand requests using fetchChannelHistory
     * @param {Object} message - Discord message object
     * @param {string} content - Message content (lowercase)
     * @returns {boolean} - True if handled
     */
    async handleExpandRequest(message, content) {
        if (!/^(expand|more|details|elaborate)$/i.test(content.trim())) {
            return false;
        }

        try {
            logger.info('Processing expand request using fetchChannelHistory', {
                channelId: message.channel.id,
                userId: message.author.id
            });

            // Show typing indicator
            await message.channel.sendTyping();

            // Get a random trading quote
            const randomQuote = this.tradingQuotes[Math.floor(Math.random() * this.tradingQuotes.length)];

            // Send thinking message for expand request
            const thinkingText = `🔍 Analyzing recent conversation and preparing detailed expansion...\n\n💭 *"${randomQuote}"*`;
            const thinkingEmbed = this.embedBuilder.createBasicEmbed(
                '🔄 TradeFast is thinking...',
                thinkingText,
                0x0099ff // Blue color for thinking
            );
            
            // Add a subtle footer
            thinkingEmbed.setFooter({ 
                text: 'Processing expansion request...',
                iconURL: this.client.user.displayAvatarURL()
            });
            
            // Add timestamp
            thinkingEmbed.setTimestamp();
            
            const thinkingMessage = await message.reply({ embeds: [thinkingEmbed] });

            // Use ChatHistoryManager to fetch recent channel history
            const messages = await this.chatHistoryManager.fetchChannelHistory(message.channel, {
                limit: 15, // Get last 15 messages for better context
            });

            if (messages.length === 0) {
                const fallbackEmbed = this.embedBuilder.createBasicEmbed(
                    '💡 Expand Request',
                    'No recent messages found to expand on. Try asking a specific question first!',
                    0xFFA500
                );
                await message.reply({ embeds: [fallbackEmbed] });
                return true;
            }

            // Analyze messages to find what to expand on
            let detectedTicker = null;
            let detectedTopic = null;
            let lastUserQuery = null;
            let lastBotResponse = null;

            // Process messages from most recent to oldest
            for (let i = messages.length - 1; i >= 0; i--) {
                const msg = messages[i];

                // Skip the current "expand" message (should be most recent)
                if (i === messages.length - 1 && /^(expand|more|details|elaborate)$/i.test(msg.content)) {
                    continue;
                }

                // Look for tickers in message content
                if (!detectedTicker) {
                    // Check for explicit ticker mentions
                    const tickerMatches = [
                        ...msg.content.matchAll(/\$([A-Z]{2,6})\b/g),
                        ...msg.content.matchAll(/\b([A-Z]{2,6})\b/g)
                    ];

                    for (const match of tickerMatches) {
                        const ticker = match[1];
                        // Common stock tickers
                        if (['AAPL', 'TSLA', 'NVDA', 'AMZN', 'GOOGL', 'GOOG', 'MSFT', 'META', 'NFLX', 'AMD', 'INTC', 'CRM', 'ORCL', 'ADBE', 'PYPL', 'UBER', 'LYFT', 'COIN', 'HOOD', 'PLTR', 'SOFI', 'AI', 'SMCI', 'ARM', 'SPY', 'QQQ', 'IWM'].includes(ticker)) {
                            detectedTicker = ticker;
                            break;
                        }
                    }

                    // Check for crypto mentions
                    if (!detectedTicker) {
                        if (/bitcoin|btc/i.test(msg.content)) detectedTicker = 'BTC';
                        else if (/ethereum|eth/i.test(msg.content)) detectedTicker = 'ETH';
                        else if (/solana|sol/i.test(msg.content)) detectedTicker = 'SOL';
                        else if (/cardano|ada/i.test(msg.content)) detectedTicker = 'ADA';
                    }
                }

                // Track bot responses and user queries
                if (msg.author === 'TradeFast.AI' || msg.author.includes('TradeFast')) {
                    if (!lastBotResponse) {
                        lastBotResponse = msg.content;
                    }
                } else {
                    if (!lastUserQuery && msg.content.length > 10) {
                        lastUserQuery = msg.content;
                    }
                }

                // Look for general trading topics
                if (!detectedTopic) {
                    if (/market|markets|spy|qqq|indices/i.test(msg.content)) detectedTopic = 'market outlook';
                    else if (/crypto|cryptocurrency/i.test(msg.content)) detectedTopic = 'crypto market';
                    else if (/trading|technical analysis|ta/i.test(msg.content)) detectedTopic = 'trading analysis';
                    else if (/earnings|fundamentals/i.test(msg.content)) detectedTopic = 'fundamental analysis';
                    else if (/options|calls|puts/i.test(msg.content)) detectedTopic = 'options trading';
                }

                // Break if we found both ticker and have enough context
                if (detectedTicker && (lastUserQuery || lastBotResponse)) {
                    break;
                }
            }

            // Generate expansion prompt based on what we found
            let expandPrompt;
            let expandTopic = 'general analysis';

            if (detectedTicker) {
                expandTopic = detectedTicker;
                expandPrompt = `Provide a comprehensive analysis of ${detectedTicker}. Include:

**Technical Analysis:**
- Current support and resistance levels
- Moving averages (20, 50, 200-day) and momentum indicators
- Chart patterns, trends, and key breakout/breakdown levels
- Volume analysis and trading patterns
- RSI, MACD, and other technical indicators

**Fundamental Analysis:**
- Recent earnings performance and guidance
- Key business metrics and financial health
- Industry trends and competitive positioning
- Recent news, developments, or catalysts
- Valuation metrics (P/E, PEG, etc.)

**Market Context:**
- Recent price performance across timeframes
- Sector performance and rotation impacts
- Correlation with major indices (SPY, QQQ)
- Institutional vs retail sentiment
- Options flow and unusual activity

**Risk Assessment:**
- Key risks and potential negative catalysts
- Volatility considerations and historical patterns
- Correlation risks with broader markets
- Sector-specific headwinds or tailwinds

**Trading Outlook:**
- Short-term trading levels and scenarios
- Medium-term investment thesis
- Key events to watch (earnings, product launches, etc.)
- Position sizing and risk management considerations

Make it detailed, educational, and actionable. Include proper disclaimers.`;

            } else if (detectedTopic) {
                expandTopic = detectedTopic;
                expandPrompt = `Provide comprehensive analysis of ${detectedTopic}. Include current trends, key factors, opportunities, risks, and practical insights for traders and investors.`;

            } else if (lastUserQuery) {
                expandTopic = 'previous question';
                expandPrompt = `The user previously asked: "${lastUserQuery}" and now wants detailed expansion. Provide comprehensive analysis with specific examples, data, and actionable insights.`;

            } else {
                expandTopic = 'recent discussion';
                expandPrompt = `Based on the recent conversation, provide detailed market analysis covering current trends, key sectors, trading opportunities, and risk factors. Make it comprehensive and educational.`;
            }

            logger.info('Generating expansion', {
                detectedTicker,
                detectedTopic,
                expandTopic,
                messagesAnalyzed: messages.length
            });

            // Process with AI
            const context = {
                user: message.author.username,
                channel: message.channel.name,
                guild: message.guild?.name,
                timestamp: message.createdAt.toISOString(),
                messageType: 'expand',
                forceDetailed: true, // Force detailed response
                expandContext: {
                    ticker: detectedTicker,
                    topic: detectedTopic,
                    lastQuery: lastUserQuery,
                    lastBotResponse: lastBotResponse?.substring(0, 100),
                    messagesAnalyzed: messages.length
                }
            };

            const chatContext = this.chatHistoryManager.analyzeRecentChat(message.channel.id);

            // Use AI processor to generate detailed response
            const aiResponse = await this.queryBatcher.processQuery(
                expandPrompt,
                message.channel.id,
                message.id,
                context,
                chatContext
            );

            if (aiResponse.success) {
                // Replace thinking message with rich response
                try {
                    await this.replaceThinkingMessageWithRichResponse(thinkingMessage, aiResponse, context, message);
                } catch (editError) {
                    logger.warn('Could not edit thinking message, sending new response:', editError.message);
                    await this.sendAIResponse(message, aiResponse, context, chatContext);
                }

                logger.info('Successfully handled expand request', {
                    ticker: detectedTicker,
                    topic: detectedTopic,
                    responseLength: aiResponse.content?.length || 0,
                    latency: aiResponse.latency
                });

                return true;
            } else {
                // Update thinking message with error
                const errorEmbed = this.embedBuilder.createErrorEmbed(
                    "I'm having trouble expanding on that right now. Please try again! 🤔"
                );
                await thinkingMessage.edit({ embeds: [errorEmbed] });
                
                throw new Error(aiResponse.error || 'AI processing failed');
            }

        } catch (error) {
            logger.error('Error handling expand request:', error);

            // Update thinking message with error if available
            if (thinkingMessage) {
                const fallbackEmbed = this.embedBuilder.createBasicEmbed(
                    '💡 Expand Request Failed',
                    'I had trouble expanding on the recent conversation. Try asking a specific question like:\n• "AAPL technical analysis"\n• "Market outlook for tech stocks"\n• "Bitcoin price prediction"\n• "NVDA earnings analysis"',
                    0xFFA500
                );
                await thinkingMessage.edit({ embeds: [fallbackEmbed] });
            } else {
                // Send helpful fallback message if no thinking message
                const fallbackEmbed = this.embedBuilder.createBasicEmbed(
                    '💡 Expand Request Failed',
                    'I had trouble expanding on the recent conversation. Try asking a specific question like:\n• "AAPL technical analysis"\n• "Market outlook for tech stocks"\n• "Bitcoin price prediction"\n• "NVDA earnings analysis"',
                    0xFFA500
                );
                await message.reply({ embeds: [fallbackEmbed] });
            }
            return true;
        }
    }

    /**
     * Determine if bot should respond to message
     * @param {Object} message - Discord message object
     * @returns {Object} - Response decision with details
     */
    shouldRespondToMessage(message) {
        const content = message.content;

        // Check direct triggers
        const botMentioned = message.mentions.has(this.client.user.id);
        const hasPrefix = content.startsWith(this.discordConfig.prefix);

        // Check if this is a reply to a bot message
        // Note: This is async but we can't await here, so we'll handle it in the main flow
        const hasReplyReference = message.reference && message.reference.messageId;

        if (botMentioned || hasPrefix || hasReplyReference) {
            return {
                respond: true,
                trigger: hasReplyReference ? 'reply' : (botMentioned ? 'mention' : 'prefix'),
                checkInsights: false
            };
        }

        // Check casual triggers
        const casualTriggers = [
            /what.{0,20}think.{0,20}about/i,
            /thoughts.{0,20}on/i,
            /opinion.{0,20}on/i,
            /analysis.{0,20}of/i,
            /\$[A-Z]{2,6}/i,
            /crypto|bitcoin|ethereum|trading|market|stocks/i
        ];

        const hasCasualTrigger = casualTriggers.some(trigger => trigger.test(content));

        if (hasCasualTrigger) {
            return {
                respond: true,
                trigger: 'casual',
                checkInsights: false
            };
        }

        // No response needed, but check for insights
        return {
            respond: false,
            trigger: null,
            checkInsights: true
        };
    }

    /**
     * Extract query from message based on trigger type
     * @param {Object} message - Discord message object
     * @param {string} triggerType - Type of trigger (mention, prefix, casual)
     * @returns {string} - Extracted query
     */
    extractQuery(message, triggerType) {
        let query = message.content;

        if (triggerType === 'mention') {
            query = query.replace(/<@!?\d+>/g, '').trim();
        } else if (triggerType === 'prefix') {
            query = query.replace(this.discordConfig.prefix, '').trim();
        }
        // For casual triggers, use the full message

        return query;
    }

    /**
     * Process AI query and send response
     * @param {Object} message - Discord message object
     * @param {string} query - User query
     * @param {string} context - context
     * @param {string} chatContext - chat context
     */
    async processAIQuery(message, query, context, chatContext, thinkingMessage = null) {
        try {
            // Try optimized processing first for market data queries
            let aiResponse;
            let processingMethod = 'traditional';
            
            if (this.queryBatcher && this.queryBatcher.aiProcessor.processQueryOptimized) {
                try {
                    // Try optimized processing
                    aiResponse = await this.queryBatcher.aiProcessor.processQueryOptimized(
                        query,
                        message.channel.id,
                        message.id,
                        context,
                        chatContext
                    );
                    
                    // If optimized processing succeeded and returned embeds, use them directly
                    if (aiResponse.success && aiResponse.embeds && aiResponse.type === 'market_data_optimized') {
                        logger.info('Using optimized market data response', { 
                            type: aiResponse.type,
                            dataPoints: aiResponse.metadata?.dataPoints,
                            strategy: aiResponse.metadata?.orchestrationStrategy
                        });
                        
                        // Replace thinking message with optimized response
                        if (thinkingMessage) {
                            await this.replaceThinkingMessageWithRichResponse(
                                thinkingMessage,
                                aiResponse.embeds,
                                context,
                                message
                            );
                        } else {
                            // Send optimized response directly
                            await message.reply({ embeds: aiResponse.embeds });
                        }
                        return;
                    }
                    
                    processingMethod = 'optimized';
                } catch (error) {
                    logger.warn('Optimized processing failed, falling back to traditional', { 
                        error: error.message,
                        query 
                    });
                }
            }
            
            // Fall back to traditional processing
            if (this.queryBatcher) {
                aiResponse = await this.queryBatcher.processQuery(
                    query,
                    message.channel.id,
                    message.id,
                    context,
                    chatContext
                );
            } else {
                // Fallback to direct AI processor
                aiResponse = await this.aiProcessor.processQuery(
                    query,
                    message.channel.id,
                    message.id,
                    context,
                    chatContext
                );
            }
            
            logger.info('AI query processed', { 
                method: processingMethod,
                success: aiResponse.success,
                type: aiResponse.type 
            });

            // Handle response based on success/failure
            if (aiResponse.success) {
                // If we have a thinking message, replace it with rich embeds
                if (thinkingMessage) {
                    try {
                        await this.replaceThinkingMessageWithRichResponse(thinkingMessage, aiResponse, context, message);
                    } catch (editError) {
                        logger.warn('Could not edit thinking message, sending new response:', editError.message);
                        await this.handleSuccessfulResponse(message, aiResponse, context);
                    }
                } else {
                    await this.handleSuccessfulResponse(message, aiResponse, context);
                }
            } else {
                await this.handleFailedResponse(message, aiResponse);
            }

        } catch (error) {
            logger.error('AI query processing error:', error);
            await this.handleProcessingError(message, error);
        }
    }
    /**
     * Handle successful AI response
     * @param {Object} message - Discord message object
     * @param {Object} aiResponse - AI response result
     * @param {Object} context - Request context
     */
    async handleSuccessfulResponse(message, aiResponse, context) {
        try {
            // Create embeds from AI response
            const chatContext = this.chatHistoryManager.analyzeRecentChat(message.channel.id);
            const embeds = this.embedBuilder.createMultipleEmbeds(
                aiResponse.content,
                aiResponse.type,
                context,
                chatContext
            );

            if (embeds.length === 0) {
                logger.warn('No embeds created from AI response', {
                    responseLength: aiResponse.content?.length,
                    responseType: aiResponse.type
                });
                await this.handleEmptyResponse(message);
                return;
            }

            // Send first embed
            const sentMessage = await message.reply({ embeds: [embeds[0]] });

            // Send additional embeds as follow-ups if needed
            if (embeds.length > 1) {
                for (let i = 1; i < embeds.length; i++) {
                    embeds[i].setTitle(`Response (${i + 1}/${embeds.length})`);
                    await message.reply({ embeds: [embeds[i]] });
                }
            }

            // Handle expansion data if available
            if (aiResponse.hasExpansion && aiResponse.expansionData && sentMessage) {
                this.storeExpandableResponse(sentMessage.id, message.channel.id, aiResponse.expansionData);
            }

            // Add batch optimization indicator if response was optimized
            if (aiResponse.batchOptimized && sentMessage) {
                try {
                    // Add a subtle reaction to indicate the response was optimized
                    await sentMessage.react('⚡');
                } catch (reactionError) {
                    // Reactions aren't critical, so just log and continue
                    logger.debug('Could not add optimization indicator reaction:', reactionError.message);
                }
            }

            // Log successful response
            logger.info('Message processed successfully', {
                user: message.author.username,
                channel: message.channel.name,
                guild: message.guild?.name,
                query: context.query?.substring(0, 100),
                responseType: aiResponse.type,
                hasExpansion: aiResponse.hasExpansion,
                batchOptimized: aiResponse.batchOptimized,
                fromCache: aiResponse.fromCache,
                latency: aiResponse.latency,
                success: true
            });

        } catch (error) {
            logger.error('Failed to handle successful AI response:', error);
            await this.handleProcessingError(message, error);
        }
    }

    /**
     * Handle failed AI response
     * @param {Object} message - Discord message object
     * @param {Object} aiResponse - Failed AI response
     */
    async handleFailedResponse(message, aiResponse) {
        try {
            let errorMessage = "I'm having trouble processing that right now. Please try again! 🤖";
            let isUserError = false;

            // Determine appropriate error message based on error type
            if (aiResponse.error) {
                if (aiResponse.error.includes('rate limit')) {
                    errorMessage = "I'm being rate limited right now. Please wait a moment and try again! ⏰";
                } else if (aiResponse.error.includes('timeout')) {
                    errorMessage = "That request took too long to process. Please try a simpler query! ⏱️";
                } else if (aiResponse.error.includes('validation')) {
                    errorMessage = "There seems to be an issue with your request format. Please try rephrasing! 📝";
                    isUserError = true;
                } else if (aiResponse.error.includes('context')) {
                    errorMessage = "I couldn't understand the context of your message. Could you be more specific? 🤔";
                    isUserError = true;
                }
            }

            // Create error embed
            const errorEmbed = this.embedBuilder.createErrorEmbed(errorMessage);

            // Add additional help for user errors
            if (isUserError) {
                errorEmbed.addFields({
                    name: '💡 Tip',
                    value: 'Try asking about specific stocks, market analysis, or type `/help` for examples!',
                    inline: false
                });
            }

            // Add retry suggestion for system errors
            if (!isUserError) {
                errorEmbed.addFields({
                    name: '🔄 Retry',
                    value: 'This is usually temporary. Try your question again in a moment.',
                    inline: false
                });
            }

            await message.reply({ embeds: [errorEmbed] });

            logger.info('Message processed unsuccessfully', {
                user: message.author.username,
                channel: message.channel.name,
                guild: message.guild?.name,
                query: message.content?.substring(0, 100),
                error: aiResponse.error,
                latency: aiResponse.latency,
                success: false
            });

        } catch (error) {
            logger.error('Failed to handle failed AI response:', error);
            // Last resort: try to send a simple text message
            try {
                await message.reply("Something went wrong. Please try again later! 😅");
            } catch (finalError) {
                logger.error('Could not send any error response:', finalError);
            }
        }
    }

    /**
     * Handle processing errors (exceptions during processing)
     * @param {Object} message - Discord message object
     * @param {Error} error - Processing error
     */
    async handleProcessingError(message, error) {
        try {
            let errorMessage = "An unexpected error occurred while processing your request. Please try again! 🔧";

            // Categorize error types
            if (error.message?.includes('network') || error.code === 'ENOTFOUND') {
                errorMessage = "I'm having network connectivity issues. Please try again in a moment! 🌐";
            } else if (error.message?.includes('permission')) {
                errorMessage = "I don't have the necessary permissions to respond here. Please contact an admin! 🔒";
            } else if (error.message?.includes('Invalid channel')) {
                errorMessage = "There's an issue with this channel configuration. Please try in a different channel! 📍";
            }

            const errorEmbed = this.embedBuilder.createErrorEmbed(errorMessage);

            // Add error ID for debugging
            const errorId = `ERR-${Date.now().toString(36).toUpperCase()}`;
            errorEmbed.setFooter({ text: `Error ID: ${errorId}` });

            await message.reply({ embeds: [errorEmbed] });

            // Log processing error with full details
            logger.error('Message processing error:', {
                errorId,
                user: message.author.username,
                channel: message.channel.name,
                guild: message.guild?.name,
                message: message.content?.substring(0, 100),
                error: error.message,
                stack: error.stack
            });

        } catch (replyError) {
            logger.error('Could not send processing error response:', replyError);

            // Final fallback: try simple text message
            try {
                await message.reply("❌ Error occurred. Please try again later.");
            } catch (finalError) {
                logger.error('Complete failure to respond to user:', finalError);
            }
        }
    }

    /**
     * Handle empty response from AI
     * @param {Object} message - Discord message object
     */
    async handleEmptyResponse(message) {
        try {
            const embed = this.embedBuilder.createBasicEmbed(
                '🤔 No Response Generated',
                "I couldn't generate a meaningful response to that. Could you try rephrasing your question or being more specific?",
                0xffa500 // Orange color
            );

            embed.addFields({
                name: '💡 Suggestions',
                value: '• Ask about specific stocks (e.g., "AAPL price")\n• Request market analysis\n• Use `/help` for examples',
                inline: false
            });

            await message.reply({ embeds: [embed] });

        } catch (error) {
            logger.error('Failed to handle empty response:', error);
            try {
                await message.reply("I couldn't generate a response to that. Please try rephrasing! 🤔");
            } catch (finalError) {
                logger.error('Could not send empty response message:', finalError);
            }
        }
    }

    /**
     * Store expandable response for later expansion
     * @param {string} botMessageId - Bot's message ID
     * @param {string} channelId - Discord channel ID
     * @param {Object} expansionData - Expansion data
     */
    storeExpandableResponse(botMessageId, channelId, expansionData) {
        try {
            // Use AIProcessor's expansion storage if available
            if (this.aiProcessor && typeof this.aiProcessor.storeExpandableResponse === 'function') {
                this.aiProcessor.storeExpandableResponse(botMessageId, channelId, expansionData);
            } else {
                // Fallback: store locally (you might want to implement this)
                logger.debug('Expansion data available but no storage method', {
                    botMessageId,
                    channelId,
                    hasContent: !!expansionData.content
                });
            }
        } catch (error) {
            logger.warn('Failed to store expandable response:', error);
        }
    }

    /**
     * Send AI response as Discord embeds
     * @param {Object} message - Discord message object
     * @param {Object} aiResponse - AI response data
     * @param {Object} context - Request context
     * @param {Object} chatContext - Chat analysis context
     * @returns {Object} - The sent message object
     */
    async sendAIResponse(message, aiResponse, context, chatContext) {
        try {
            const embeds = this.embedBuilder.createMultipleEmbeds(
                aiResponse.content,
                aiResponse.type,
                context,
                chatContext
            );

            let sentMessage = null;

            // Send first embed as reply
            if (embeds.length > 0) {
                sentMessage = await message.reply({ embeds: [embeds[0]] });
            }

            // Send additional embeds as follow-ups
            for (let i = 1; i < embeds.length; i++) {
                await message.reply({ embeds: [embeds[i]] });
            }

            return sentMessage; // Return the first message for expansion tracking

        } catch (error) {
            logger.error('Error sending AI response:', error);
            await this.sendErrorMessage(message, 'Failed to send response');
            return null;
        }
    }

    // ... (rest of your existing methods: sendHelpMessage, sendErrorMessage, generatePeriodicInsight, etc.)
    // I've kept only the essential methods for brevity, but you can copy over the rest from your original file

    /**
     * Send help message
     * @param {Object} message - Discord message object
     */
    async sendHelpMessage(message) {
        try {
            const helpEmbed = this.embedBuilder.createHelpEmbed(
                this.client.user.username,
                this.discordConfig.prefix
            );
            await message.reply({ embeds: [helpEmbed] });
        } catch (error) {
            logger.error('Error sending help message:', error);
        }
    }

    /**
     * Send error message
     * @param {Object} message - Discord message object
     * @param {string} errorText - Custom error text
     */
    async sendErrorMessage(message, errorText = null) {
        try {
            const errorMessage = errorText || 'An error occurred while processing your request. Please try again later.';
            const errorEmbed = this.embedBuilder.createErrorEmbed(errorMessage);
            await message.reply({ embeds: [errorEmbed] });
        } catch (replyError) {
            logger.error('Failed to send error message:', replyError);
        }
    }

    /**
     * Generate and send periodic insight
     * @param {Object} channel - Discord channel object
     */
    async generatePeriodicInsight(channel) {
        try {
            const chatContext = this.chatHistoryManager.analyzeRecentChat(channel.id);
            const insight = await this.queryBatcher.generatePeriodicInsight(chatContext);

            if (insight) {
                const embed = this.embedBuilder.createContextualEmbed(
                    insight.content,
                    'insight',
                    {},
                    chatContext
                );
                await channel.send({ embeds: [embed] });
            }
        } catch (error) {
            logger.error('Error generating periodic insight:', error);
        }
    }

    /**
     * Check if channel is allowed
     * @param {string} channelId - Discord channel ID
     * @returns {boolean} - True if allowed
     */
    isAllowedChannel(channelId) {
        const allowedChannels = this.discordConfig.allowedChannels;
        if (allowedChannels.length === 0) return true;
        return allowedChannels.includes(channelId);
    }

    /**
     * Get message handler statistics
     * @returns {Object} - Statistics
     */
    getStats() {
        return {
            messagesProcessed: this.messageCount,
            errorsEncountered: this.errorCount,
            successRate: this.messageCount > 0 ?
                ((this.messageCount - this.errorCount) / this.messageCount * 100).toFixed(2) + '%' :
                '100%'
        };
    }

    /**
     * Check if a message is a reply to a bot message
     * @param {string} messageId - The referenced message ID
     * @param {Object} channel - Discord channel object
     * @returns {boolean} - True if reply to bot message
     */
    async isReplyToBotMessage(messageId, channel) {
        try {
            const referencedMessage = await channel.messages.fetch(messageId);
            return referencedMessage.author.id === this.client.user.id;
        } catch (error) {
            logger.debug('Could not fetch referenced message:', error.message);
            return false;
        }
    }

    /**
     * Replace thinking message with rich response embeds
     * @param {Object} thinkingMessage - The thinking message to replace
     * @param {Object} aiResponse - AI response data
     * @param {Object} context - Request context
     * @param {Object} originalMessage - Original user message
     */
    async replaceThinkingMessageWithRichResponse(thinkingMessage, aiResponse, context, originalMessage) {
        try {
            // Create rich embeds from AI response
            const chatContext = this.chatHistoryManager.analyzeRecentChat(originalMessage.channel.id);
            const embeds = this.embedBuilder.createMultipleEmbeds(
                aiResponse.content,
                aiResponse.type,
                context,
                chatContext
            );

            if (embeds.length === 0) {
                logger.warn('No embeds created from AI response for thinking message replacement', {
                    responseLength: aiResponse.content?.length,
                    responseType: aiResponse.type
                });
                // Fall back to simple text replacement
                await thinkingMessage.edit(aiResponse.content);
                return;
            }

            // Replace thinking message with first embed
            await thinkingMessage.edit({ embeds: [embeds[0]] });

            // Send additional embeds as follow-ups if needed
            if (embeds.length > 1) {
                for (let i = 1; i < embeds.length; i++) {
                    embeds[i].setTitle(`Response (${i + 1}/${embeds.length})`);
                    await originalMessage.reply({ embeds: [embeds[i]] });
                }
            }

            // Handle expansion data if available
            if (aiResponse.hasExpansion && aiResponse.expansionData) {
                this.storeExpandableResponse(thinkingMessage.id, originalMessage.channel.id, aiResponse.expansionData);
            }

            // Add batch optimization indicator if response was optimized
            if (aiResponse.batchOptimized) {
                try {
                    await thinkingMessage.react('⚡');
                } catch (reactionError) {
                    logger.debug('Could not add optimization indicator reaction:', reactionError.message);
                }
            }

            logger.info('Thinking message replaced with rich response', {
                user: originalMessage.author.username,
                channel: originalMessage.channel.name,
                responseType: aiResponse.type,
                embedCount: embeds.length
            });

        } catch (error) {
            logger.error('Failed to replace thinking message with rich response:', error);
            throw error; // Re-throw to trigger fallback
        }
    }

    /**
     * Generate appropriate thinking text based on query
     * @param {string} query - User query
     * @returns {string} - Thinking message text
     */
    generateThinkingText(query) {
        if (!query) return 'Analyzing your request...';
        
        const lowerQuery = query.toLowerCase();
        
        // Get a random trading quote
        const randomQuote = this.tradingQuotes[Math.floor(Math.random() * this.tradingQuotes.length)];
        
        // Market data specific messages
        if (lowerQuery.includes('level') || lowerQuery.includes('support') || lowerQuery.includes('resistance')) {
            return `📊 Analyzing support and resistance levels...\n\n💭 *"${randomQuote}"*`;
        }
        if (lowerQuery.includes('price') || lowerQuery.includes('quote')) {
            return `💰 Fetching current market prices...\n\n💭 *"${randomQuote}"*`;
        }
        if (lowerQuery.includes('bar') || lowerQuery.includes('chart')) {
            return `📈 Analyzing price charts and patterns...\n\n💭 *"${randomQuote}"*`;
        }
        if (lowerQuery.includes('change') || lowerQuery.includes('percent')) {
            return `📊 Calculating price changes and percentages...\n\n💭 *"${randomQuote}"*`;
        }
        
        // Trading analysis messages
        if (lowerQuery.includes('analyze') || lowerQuery.includes('analysis')) {
            return `🔍 Performing comprehensive market analysis...\n\n💭 *"${randomQuote}"*`;
        }
        if (lowerQuery.includes('trend') || lowerQuery.includes('pattern')) {
            return `📊 Identifying market trends and patterns...\n\n💭 *"${randomQuote}"*`;
        }
        if (lowerQuery.includes('compare') || lowerQuery.includes('vs')) {
            return `⚖️ Comparing market data and performance...\n\n💭 *"${randomQuote}"*`;
        }
        
        // General messages with random quote
        return `Analyzing your request...\n\n💭 *"${randomQuote}"*`;
    }

}

module.exports = MessageHandler;