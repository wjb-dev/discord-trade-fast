const { SlashCommandBuilder, REST, Routes } = require('discord.js');
const config = require('../config');
const logger = require('../core/Logger');

class CommandManager {
    constructor(discordClient, rateLimitManager, chatHistoryManager, queryBatcher, embedBuilder) {
        this.client = discordClient;
        this.rateLimitManager = rateLimitManager;
        this.chatHistoryManager = chatHistoryManager;
        this.queryBatcher = queryBatcher;
        this.embedBuilder = embedBuilder;

        this.commands = new Map();
        this.commandsExecuted = 0;
        this.commandsSucceeded = 0;

        this.setupCommands();
    }

    /**
     * Setup all slash commands
     */
    setupCommands() {
        // CONSOLIDATED COMMAND 1: /analyze - The main analysis command
        this.registerCommand('analyze', {
            description: 'Comprehensive analysis of symbols, markets, or trading concepts',
            options: [{
                name: 'target',
                description: 'What to analyze (symbol, market, concept, or "context" for chat analysis)',
                type: 3, // STRING
                required: true
            }, {
                name: 'type',
                description: 'Type of analysis',
                type: 3, // STRING
                required: false,
                choices: [
                    { name: 'Technical Analysis', value: 'technical' },
                    { name: 'Fundamental Analysis', value: 'fundamental' },
                    { name: 'Risk Assessment', value: 'risk' },
                    { name: 'Market Overview', value: 'market' },
                    { name: 'Portfolio Review', value: 'portfolio' },
                    { name: 'Full Analysis', value: 'comprehensive' }
                ]
            }, {
                name: 'timeframe',
                description: 'Analysis timeframe (for market/context analysis)',
                type: 3, // STRING
                required: false
            }],
            handler: this.handleUnifiedAnalyzeCommand.bind(this)
        });

        // CONSOLIDATED COMMAND 2: /insights - Enhanced insights with focus options
        this.registerCommand('insights', {
            description: 'Generate trading insights from chat history with focus areas',
            options: [{
                name: 'focus',
                description: 'Focus area for insights',
                type: 3, // STRING
                required: false,
                choices: [
                    { name: 'Sentiment Analysis', value: 'sentiment' },
                    { name: 'Risk Patterns', value: 'risk' },
                    { name: 'Trading Themes', value: 'themes' },
                    { name: 'Educational Gaps', value: 'education' },
                    { name: 'Market Timing', value: 'timing' },
                    { name: 'Full Insights', value: 'comprehensive' }
                ]
            }, {
                name: 'messages',
                description: 'Number of messages to analyze (default: 50)',
                type: 4, // INTEGER
                required: false
            }, {
                name: 'timeframe',
                description: 'Time period (e.g., "2h", "1d")',
                type: 3, // STRING
                required: false
            }],
            handler: this.handleEnhancedInsightsCommand.bind(this)
        });

        // COMMAND 3: /help - Enhanced help
        this.registerCommand('help', {
            description: 'Comprehensive help and feature guide',
            options: [{
                name: 'topic',
                description: 'Specific help topic',
                type: 3, // STRING
                required: false,
                choices: [
                    { name: 'Commands', value: 'commands' },
                    { name: 'Natural Chat', value: 'chat' },
                    { name: 'Analysis Types', value: 'analysis' },
                    { name: 'Market Data', value: 'data' },
                    { name: 'Examples', value: 'examples' }
                ]
            }],
            handler: this.handleHelpCommand.bind(this)
        });

        // COMMAND 4: /status - Enhanced status
        this.registerCommand('status', {
            description: 'Bot status, performance metrics, and diagnostics',
            options: [{
                name: 'detail',
                description: 'Detail level',
                type: 3, // STRING
                required: false,
                choices: [
                    { name: 'Basic', value: 'basic' },
                    { name: 'Performance', value: 'performance' },
                    { name: 'Diagnostics', value: 'diagnostics' }
                ]
            }],
            handler: this.handleStatusCommand.bind(this)
        });

        logger.info(`Streamlined to ${this.commands.size} powerful commands`);
    }

    /**
     * Register a slash command with proper choices support
     * @param {string} name - Command name
     * @param {Object} config - Command configuration
     */
    registerCommand(name, config) {
        const command = new SlashCommandBuilder()
            .setName(name)
            .setDescription(config.description);

        // Add options with proper choices support
        config.options?.forEach(option => {
            switch (option.type) {
                case 3: // STRING
                    const stringOption = opt => {
                        opt.setName(option.name)
                            .setDescription(option.description)
                            .setRequired(option.required || false);

                        // Add choices if they exist
                        if (option.choices && option.choices.length > 0) {
                            option.choices.forEach(choice => {
                                opt.addChoices(choice);
                            });
                        }

                        return opt;
                    };
                    command.addStringOption(stringOption);
                    break;
                case 4: // INTEGER
                    command.addIntegerOption(opt =>
                        opt.setName(option.name)
                            .setDescription(option.description)
                            .setRequired(option.required || false)
                    );
                    break;
                case 5: // BOOLEAN
                    command.addBooleanOption(opt =>
                        opt.setName(option.name)
                            .setDescription(option.description)
                            .setRequired(option.required || false)
                    );
                    break;
            }
        });

        this.commands.set(name, {
            builder: command,
            config,
            handler: config.handler
        });
    }

    // ===========================================
    // NEW UNIFIED COMMAND HANDLERS
    // ===========================================

    /**
     * Handle unified /analyze command
     * @param {Object} interaction - Discord interaction
     */
    async handleUnifiedAnalyzeCommand(interaction) {
        const target = interaction.options.getString('target');
        const analysisType = interaction.options.getString('type') || 'comprehensive';
        const timeframe = interaction.options.getString('timeframe');

        let query;
        let context = {
            command: 'analyze',
            analysisType,
            user: interaction.user.username,
            channel: interaction.channel.name,
            guild: interaction.guild?.name,
            forceDetailed: true
        };

        try {
            // Route based on target type
            if (target.toLowerCase() === 'context' || target.toLowerCase() === 'chat') {
                // Chat context analysis
                return await this.handleChatContextAnalysis(interaction, analysisType, timeframe);
            } else if (this.isMarketQuery(target)) {
                // Market analysis
                query = this.buildMarketAnalysisQuery(target, analysisType);
                context.target = 'market';
            } else if (this.isTickerSymbol(target)) {
                // Symbol analysis
                query = this.buildSymbolAnalysisQuery(target, analysisType);
                context.symbol = target;
                context.target = 'symbol';
            } else {
                // Concept/strategy analysis
                query = this.buildConceptAnalysisQuery(target, analysisType);
                context.concept = target;
                context.target = 'concept';
            }

            await this.processUnifiedAICommand(interaction, query, context);

        } catch (error) {
            logger.error('Unified analyze command error:', error);
            await interaction.editReply({
                embeds: [this.embedBuilder.createErrorEmbed(
                    'Failed to process analysis request. Please try again.'
                )]
            });
        }
    }

    /**
     * Handle enhanced /insights command
     * @param {Object} interaction - Discord interaction
     */
    async handleEnhancedInsightsCommand(interaction) {
        const focus = interaction.options.getString('focus') || 'comprehensive';
        const messageLimit = Math.min(
            interaction.options.getInteger('messages') || 50,
            config.getInsightsConfig().maxMessages
        );
        const timeframe = interaction.options.getString('timeframe');

        try {
            // Fetch channel history
            const messages = await this.chatHistoryManager.fetchChannelHistory(interaction.channel, {
                limit: messageLimit,
                timeframe: timeframe
            });

            if (messages.length === 0) {
                await interaction.editReply({
                    embeds: [this.embedBuilder.createErrorEmbed(
                        'No suitable messages found for analysis. Try expanding the timeframe or message count.'
                    )]
                });
                return;
            }

            // Generate focused insights using existing system
            const focusedContext = {
                requestedBy: interaction.user.username,
                guild: interaction.guild?.name,
                focus: focus,
                includeOnly: this.getFocusTypes(focus)
            };

            const insights = await this.queryBatcher.generateInsights(
                messages,
                interaction.channel.name,
                focusedContext
            );

            if (insights.success) {
                await this.sendFocusedInsightsResponse(interaction, insights, focus);
            } else {
                await interaction.editReply({
                    embeds: [this.embedBuilder.createErrorEmbed(
                        insights.error || 'Failed to generate insights'
                    )]
                });
            }

        } catch (error) {
            logger.error('Enhanced insights command error:', error);
            await interaction.editReply({
                embeds: [this.embedBuilder.createErrorEmbed(
                    'Failed to generate insights. Please try again.'
                )]
            });
        }
    }

    // ===========================================
    // MISSING HELPER METHODS
    // ===========================================

    /**
     * Handle chat context analysis
     * @param {Object} interaction - Discord interaction
     * @param {string} analysisType - Type of analysis
     * @param {string} timeframe - Timeframe for analysis
     */
    async handleChatContextAnalysis(interaction, analysisType, timeframe) {
        try {
            // Fetch recent chat for context analysis
            const messages = await this.chatHistoryManager.fetchChannelHistory(interaction.channel, {
                limit: 100,
                timeframe: timeframe || '2h'
            });

            if (messages.length === 0) {
                await interaction.editReply({
                    embeds: [this.embedBuilder.createErrorEmbed(
                        'No recent chat activity found for context analysis.'
                    )]
                });
                return;
            }

            // Build query based on analysis type
            const query = this.buildChatContextQuery(analysisType, messages.length);
            const context = {
                command: 'analyze',
                analysisType,
                target: 'chat-context',
                user: interaction.user.username,
                channel: interaction.channel.name,
                guild: interaction.guild?.name,
                forceDetailed: true,
                messagesAnalyzed: messages.length
            };

            await this.processUnifiedAICommand(interaction, query, context);

        } catch (error) {
            logger.error('Chat context analysis error:', error);
            await interaction.editReply({
                embeds: [this.embedBuilder.createErrorEmbed(
                    'Failed to analyze chat context. Please try again.'
                )]
            });
        }
    }

    /**
     * Process unified AI command
     * @param {Object} interaction - Discord interaction
     * @param {string} query - AI query
     * @param {Object} context - Request context
     */
    async processUnifiedAICommand(interaction, query, context) {
        try {
            const chatContext = this.chatHistoryManager.analyzeRecentChat(interaction.channel.id);

            // Use QueryBatcher for command processing too
            const aiResponse = await this.queryBatcher.processQuery(
                query,
                interaction.channel.id,
                interaction.id,
                context,
                chatContext
            );

            if (aiResponse.success) {
                const embeds = this.embedBuilder.createMultipleEmbeds(
                    aiResponse.content,
                    aiResponse.type,
                    context,
                    chatContext
                );

                // Add batch optimization indicator if response was optimized
                if (aiResponse.batchOptimized) {
                    const batchIndicator = embeds[0].data.footer || {};
                    batchIndicator.text = (batchIndicator.text || '') + ' ⚡ Optimized';
                    embeds[0].setFooter(batchIndicator);
                }

                // Send embeds (existing logic)
                if (embeds.length > 0) {
                    const titleMap = {
                        'symbol': `📈 ${context.symbol} Analysis`,
                        'market': '📊 Market Analysis',
                        'concept': '📚 Concept Analysis',
                        'chat-context': '💬 Chat Context Analysis'
                    };

                    const title = titleMap[context.target] || '📊 Analysis Results';
                    embeds[0].setTitle(title);

                    await interaction.editReply({ embeds: [embeds[0]] });

                    for (let i = 1; i < embeds.length; i++) {
                        embeds[i].setTitle(`Analysis (${i + 1}/${embeds.length})`);
                        await interaction.followUp({ embeds: [embeds[i]] });
                    }
                }
            } else {
                await interaction.editReply({
                    embeds: [this.embedBuilder.createErrorEmbed(
                        aiResponse.error || 'Failed to process your analysis request'
                    )]
                });
            }

        } catch (error) {
            logger.error('Unified AI command processing error:', error);
            await interaction.editReply({
                embeds: [this.embedBuilder.createErrorEmbed(
                    'An error occurred while processing your request. Please try again.'
                )]
            });
        }
    }

    /**
     * Send focused insights response
     * @param {Object} interaction - Discord interaction
     * @param {Object} insights - Generated insights
     * @param {string} focus - Focus area
     */
    async sendFocusedInsightsResponse(interaction, insights, focus) {
        try {
            // Create focused header embed
            const headerEmbed = this.embedBuilder.createInsightsHeaderEmbed(
                interaction.channel.name,
                insights.metadata,
                interaction.user.username
            );

            // Add focus information to header
            if (focus !== 'comprehensive') {
                headerEmbed.addFields({
                    name: '🎯 Analysis Focus',
                    value: this.getFocusDescription(focus),
                    inline: false
                });
            }

            await interaction.editReply({ embeds: [headerEmbed] });

            // Send analysis results with focus-specific formatting
            const resultEmbeds = this.createFocusedEmbeds(insights.content, focus, insights.metadata);

            for (const embed of resultEmbeds) {
                await interaction.followUp({ embeds: [embed] });
            }

            // Send disclaimer
            const disclaimerEmbed = this.embedBuilder.createDisclaimerEmbed();
            await interaction.followUp({ embeds: [disclaimerEmbed] });

            // Log insights generation
            if (logger.logInsightsGenerated) {
                logger.logInsightsGenerated({
                    channel: interaction.channel.name,
                    messagesAnalyzed: insights.metadata.messagesAnalyzed,
                    participants: insights.metadata.participants,
                    requestedBy: interaction.user.username,
                    focus: focus,
                    success: true
                });
            }

        } catch (error) {
            logger.error('Failed to send focused insights response:', error);
            await interaction.editReply({
                embeds: [this.embedBuilder.createErrorEmbed(
                    'Failed to send insights response'
                )]
            });
        }
    }

    // ===========================================
    // QUERY BUILDING HELPER METHODS
    // ===========================================

    buildSymbolAnalysisQuery(symbol, type) {
        const queries = {
            technical: `Provide comprehensive technical analysis for ${symbol}. Include price action, key levels, indicators, and trading opportunities.`,
            fundamental: `Analyze ${symbol} fundamentally. Include business overview, financials, growth prospects, and valuation.`,
            risk: `Perform detailed risk analysis for ${symbol}. Include volatility, correlations, sector risks, and position sizing recommendations.`,
            comprehensive: `Provide complete analysis of ${symbol} covering technical, fundamental, and risk perspectives with actionable insights.`
        };
        return queries[type] || queries.comprehensive;
    }

    buildMarketAnalysisQuery(target, type) {
        const queries = {
            technical: `Analyze current market technical conditions including major indices, sector rotation, and key technical levels.`,
            fundamental: `Provide fundamental market analysis covering economic indicators, earnings outlook, and macroeconomic factors.`,
            risk: `Assess current market risks including volatility, correlations, sector concentration, and systemic risks.`,
            comprehensive: `Comprehensive market analysis covering technical setup, fundamental drivers, risks, and strategic outlook.`
        };
        return queries[type] || queries.comprehensive;
    }

    buildConceptAnalysisQuery(concept, type) {
        return `Provide detailed analysis and educational content about: ${concept}. Focus on ${type} aspects with practical applications and examples.`;
    }

    buildChatContextQuery(analysisType, messageCount) {
        const queries = {
            technical: `Analyze the technical trading discussions from the last ${messageCount} messages. Identify key technical themes, mentioned support/resistance levels, and trading setups discussed.`,
            fundamental: `Analyze fundamental analysis discussions from recent chat. Identify key fundamental themes, economic factors, and company analysis mentioned.`,
            risk: `Perform risk analysis of the trading discussions. Identify potential risk factors, risk management strategies discussed, and warning signs.`,
            comprehensive: `Provide comprehensive analysis of recent trading discussions covering technical themes, fundamental factors, sentiment, and educational opportunities.`
        };
        return queries[analysisType] || queries.comprehensive;
    }

    // ===========================================
    // FOCUS SYSTEM HELPER METHODS
    // ===========================================

    getFocusTypes(focus) {
        const focusMap = {
            'sentiment': ['sentiment'],
            'risk': ['risk'],
            'themes': ['themes'],
            'education': ['educational'],
            'timing': ['timing'],
            'comprehensive': null // null means include all types
        };
        return focusMap[focus] || null;
    }

    getFocusDescription(focus) {
        const descriptions = {
            'sentiment': 'Market sentiment and emotional patterns in the discussion',
            'risk': 'Risk assessment and warning signs in trading discussions',
            'themes': 'Trending topics and emerging patterns',
            'education': 'Learning opportunities and knowledge gaps',
            'timing': 'Market timing and event-based analysis',
            'comprehensive': 'Complete analysis across all areas'
        };
        return descriptions[focus] || 'Custom analysis focus';
    }

    createFocusedEmbeds(content, focus, metadata) {
        // Use existing embed builder but with focus-specific styling
        const embeds = this.embedBuilder.createMultipleEmbeds(
            content,
            'insights',
            { focus: focus },
            {}
        );

        // Customize embeds based on focus
        embeds.forEach((embed, index) => {
            const focusEmoji = this.getFocusEmoji(focus);
            const focusTitle = this.getFocusTitle(focus);

            if (index === 0) {
                embed.setTitle(`${focusEmoji} ${focusTitle} Analysis`);
            } else {
                embed.setTitle(`${focusEmoji} ${focusTitle} (${index + 1}/${embeds.length})`);
            }

            // Set color based on focus
            embed.setColor(this.getFocusColor(focus));
        });

        return embeds;
    }

    getFocusEmoji(focus) {
        const emojis = {
            'sentiment': '📊',
            'risk': '⚠️',
            'themes': '🔍',
            'education': '📚',
            'timing': '⏰',
            'comprehensive': '🧠'
        };
        return emojis[focus] || '📈';
    }

    getFocusTitle(focus) {
        const titles = {
            'sentiment': 'Sentiment',
            'risk': 'Risk Assessment',
            'themes': 'Trading Themes',
            'education': 'Educational',
            'timing': 'Market Timing',
            'comprehensive': 'Comprehensive Insights'
        };
        return titles[focus] || 'Focused Insights';
    }

    getFocusColor(focus) {
        const colors = {
            'sentiment': 0x3498db, // Blue
            'risk': 0xe74c3c,     // Red
            'themes': 0x9b59b6,   // Purple
            'education': 0x2ecc71, // Green
            'timing': 0xf39c12,   // Orange
            'comprehensive': 0x00AE86 // Teal (default)
        };
        return colors[focus] || 0x00AE86;
    }

    // ===========================================
    // VALIDATION HELPER METHODS
    // ===========================================

    isTickerSymbol(text) {
        return /^[A-Z]{1,6}$/.test(text) || /^[A-Z]{1,5}\/[A-Z]{1,5}$/.test(text);
    }

    isMarketQuery(text) {
        const marketTerms = ['market', 'indices', 'sectors', 'economy', 'fed', 'rates'];
        return marketTerms.some(term => text.toLowerCase().includes(term));
    }

    // ===========================================
    // ORIGINAL COMMAND HANDLING SYSTEM
    // ===========================================

    /**
     * Deploy commands to Discord
     */
    async deployCommands() {
        try {
            const discordConfig = config.getDiscordConfig();
            const rest = new REST({ version: '10' }).setToken(discordConfig.token);
            const commandData = Array.from(this.commands.values()).map(cmd => cmd.builder.toJSON());

            logger.info(`Deploying ${commandData.length} application commands...`);

            if (config.isDevelopment() && discordConfig.guildId) {
                await rest.put(
                    Routes.applicationGuildCommands(discordConfig.clientId, discordConfig.guildId),
                    { body: commandData }
                );
                logger.info('Successfully deployed guild commands!');
            } else {
                await rest.put(
                    Routes.applicationCommands(discordConfig.clientId),
                    { body: commandData }
                );
                logger.info('Successfully deployed global commands!');
            }
        } catch (error) {
            logger.error('Failed to deploy commands:', error);
            throw error;
        }
    }

    /**
     * Handle slash command interactions
     */
    async handleInteraction(interaction) {
        if (!interaction.isChatInputCommand()) return;

        const startTime = Date.now();
        this.commandsExecuted++;

        try {
            const { commandName } = interaction;
            const command = this.commands.get(commandName);

            if (!command) {
                await interaction.reply({
                    embeds: [this.embedBuilder.createErrorEmbed('Unknown command.')],
                    ephemeral: true
                });
                return;
            }

            // Check permissions and rate limits
            if (!this.checkCommandPermissions(interaction, command)) {
                return;
            }

            if (!this.checkCommandRateLimit(interaction)) {
                return;
            }

            // Defer reply for processing
            await interaction.deferReply();

            // Execute command handler
            await command.handler(interaction);

            this.commandsSucceeded++;

            // Log command execution
            if (logger.logCommandExecuted) {
                logger.logCommandExecuted({
                    command: commandName,
                    user: interaction.user.username,
                    channel: interaction.channel?.name,
                    guild: interaction.guild?.name,
                    options: Object.fromEntries(
                        interaction.options.data.map(opt => [opt.name, opt.value])
                    ),
                    success: true,
                    latency: Date.now() - startTime
                });
            }

        } catch (error) {
            logger.error('Slash command error:', error);

            const errorEmbed = this.embedBuilder.createErrorEmbed(
                'An error occurred while processing your command. Please try again later.'
            );

            try {
                if (interaction.deferred) {
                    await interaction.editReply({ embeds: [errorEmbed] });
                } else {
                    await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
                }
            } catch (replyError) {
                logger.error('Failed to send command error:', replyError);
            }

            // Log failed command
            if (logger.logCommandExecuted) {
                logger.logCommandExecuted({
                    command: interaction.commandName,
                    user: interaction.user.username,
                    success: false,
                    error: error.message,
                    latency: Date.now() - startTime
                });
            }
        }
    }

    /**
     * Check command permissions
     */
    checkCommandPermissions(interaction, command) {
        const discordConfig = config.getDiscordConfig();

        // Check allowed channels
        if (discordConfig.allowedChannels.length > 0 &&
            !discordConfig.allowedChannels.includes(interaction.channel.id)) {
            interaction.reply({
                embeds: [this.embedBuilder.createErrorEmbed('This bot is not allowed in this channel.')],
                ephemeral: true
            });
            return false;
        }

        // Check insights command permissions
        if (interaction.commandName === 'insights') {
            if (!this.hasInsightsPermission(interaction.member)) {
                interaction.reply({
                    embeds: [this.embedBuilder.createErrorEmbed(
                        'You need elevated permissions to use the chat insights feature. ' +
                        'Please contact a moderator or admin.'
                    )],
                    ephemeral: true
                });
                return false;
            }
        }

        return true;
    }

    /**
     * Check command rate limit
     */
    checkCommandRateLimit(interaction) {
        const rateLimitResult = this.rateLimitManager.canMakeRequest(interaction.user.id);

        if (!rateLimitResult.allowed) {
            interaction.reply({
                embeds: [this.embedBuilder.createRateLimitEmbed(rateLimitResult)],
                ephemeral: true
            });
            return false;
        }

        return true;
    }

    /**
     * Check insights permission
     */
    hasInsightsPermission(member) {
        if (!member) return false;

        const insightsConfig = config.getInsightsConfig();

        // Check administrator permission
        if (member.permissions.has('Administrator')) return true;

        // Check specific permission
        if (member.permissions.has(insightsConfig.minPermission)) return true;

        // Check roles
        const hasInsightsRole = insightsConfig.roles.some(role =>
            member.roles.cache.some(userRole => userRole.name === role)
        );

        return hasInsightsRole;
    }

    /**
     * Handle /help command
     */
    async handleHelpCommand(interaction) {
        const topic = interaction.options.getString('topic') || 'commands';

        let helpEmbed;

        switch (topic) {
            case 'commands':
                helpEmbed = this.createCommandsHelpEmbed();
                break;
            case 'chat':
                helpEmbed = this.createChatHelpEmbed();
                break;
            case 'analysis':
                helpEmbed = this.createAnalysisHelpEmbed();
                break;
            case 'data':
                helpEmbed = this.createDataHelpEmbed();
                break;
            case 'examples':
                helpEmbed = this.createExamplesHelpEmbed();
                break;
            default:
                helpEmbed = this.createCommandsHelpEmbed();
        }

        await interaction.editReply({ embeds: [helpEmbed] });
    }

    /**
     * Handle /status command
     */
    async handleStatusCommand(interaction) {
        const detail = interaction.options.getString('detail') || 'basic';

        const uptime = process.uptime();
        const uptimeStr = `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m ${Math.floor(uptime % 60)}s`;

        let statusContent = `**Status:** Online ✅
**Uptime:** ${uptimeStr}
**Servers:** ${this.client.guilds.cache.size}
**Users:** ${this.client.users.cache.size}
**Commands Executed:** ${this.commandsExecuted}
**Success Rate:** ${this.commandsExecuted > 0 ? Math.round((this.commandsSucceeded / this.commandsExecuted) * 100) : 100}%`;

        if (detail === 'performance') {
            const memoryUsage = process.memoryUsage();
            const batcherStats = this.queryBatcher?.getStats();

            statusContent += `

**Performance Metrics:**
• Memory Used: ${(memoryUsage.heapUsed / 1024 / 1024).toFixed(2)}MB
• Memory Total: ${(memoryUsage.heapTotal / 1024 / 1024).toFixed(2)}MB
• RSS: ${(memoryUsage.rss / 1024 / 1024).toFixed(2)}MB`;

            if (batcherStats) {
                statusContent += `
• Query Batching: ${batcherStats.hitRate} efficiency
• Speed Improvement: ${batcherStats.performanceMetrics.speedImprovement.toFixed(1)}%
• Avg Batch Size: ${batcherStats.avgBatchSize.toFixed(1)}`;
            }
        }

        if (detail === 'diagnostics') {
            const memoryStats = this.memoryOptimizer?.getStats();
            const batcherStats = this.queryBatcher?.getStats();
            const contextStats = this.queryBatcher.contextManager?.getStats();

            statusContent += `

**Phase 2 Diagnostics:**
• Context Awareness: ${contextStats ? '✅ Active' : '❌ Inactive'}
• Query Batching: ${batcherStats?.enableBatching ? '✅ Enabled' : '❌ Disabled'}
• Memory Optimization: ${memoryStats?.monitoring ? '✅ Monitoring' : '❌ Disabled'}
• Streamlined Commands: ✅ 4 Unified Commands

**Performance Metrics:**`;

            if (batcherStats) {
                statusContent += `
• Batch Hit Rate: ${batcherStats.hitRate}
• Speed Improvement: ${batcherStats.performanceMetrics.speedImprovement.toFixed(1)}%
• Avg Batch Size: ${batcherStats.avgBatchSize.toFixed(1)}`;
            }

            if (memoryStats) {
                statusContent += `
• Memory Usage: ${memoryStats.currentMemory.heapUsage}
• Optimizations: ${memoryStats.optimizations}
• Memory Freed: ${memoryStats.memoryFreedMB}`;
            }

            if (contextStats) {
                statusContent += `
• Context Enhanced: ${contextStats.contextEnhanced}
• Active Threads: ${contextStats.activeThreads}
• Pattern Matches: ${contextStats.patternMatches}`;
            }
        }

        statusContent += `

**Features:**
• Context-aware responses
• Brief + Expand system
• Natural conversation triggers
• Trading insights analysis
• Rate limiting protection`;

        const statusEmbed = this.embedBuilder.createBasicEmbed(
            '🤖 Bot Status',
            statusContent,
            0x00AE86
        );

        await interaction.editReply({ embeds: [statusEmbed] });
    }

    // ===========================================
    // HELP EMBED BUILDERS
    // ===========================================

    createCommandsHelpEmbed() {
        return this.embedBuilder.createBasicEmbed(
            '📚 Command Guide',
            `**Available Commands:**

**📊 /analyze** - Comprehensive analysis tool
• \`target\`: Symbol (AAPL), market, concept, or "context"
• \`type\`: technical, fundamental, risk, comprehensive
• \`timeframe\`: For market/context analysis

**🧠 /insights** - Chat history analysis
• \`focus\`: sentiment, risk, themes, education, timing
• \`messages\`: Number to analyze (default: 50)
• \`timeframe\`: Time period (e.g., "2h", "1d")

**❓ /help** - This help system
• \`topic\`: Specific help area

**🤖 /status** - Bot diagnostics
• \`detail\`: basic, performance, diagnostics

**Natural Chat:** Just talk normally! The bot responds to natural conversation.`,
            0x3498db
        );
    }

    createChatHelpEmbed() {
        return this.embedBuilder.createBasicEmbed(
            '💬 Natural Chat Guide',
            `**Talk naturally with the bot:**

**Examples:**
• "What's AAPL trading at?"
• "Analyze Tesla fundamentals"
• "What's happening in the market?"
• "Expand" (for detailed analysis)

**Features:**
• Context awareness - references recent discussion
• Brief + Expand system
• Smart tool integration
• Market data integration

**Triggers:**
• Stock symbols ($AAPL, TSLA)
• Market questions
• Analysis requests
• Price checks`,
            0x2ecc71
        );
    }

    createAnalysisHelpEmbed() {
        return this.embedBuilder.createBasicEmbed(
            '📈 Analysis Types',
            `**Technical Analysis:**
• Price action, indicators, levels
• Chart patterns, momentum
• Support/resistance

**Fundamental Analysis:**
• Business overview, financials
• Growth prospects, valuation
• Market position

**Risk Assessment:**
• Volatility analysis
• Position sizing
• Risk management

**Market Analysis:**
• Sector rotation, indices
• Economic indicators
• Market sentiment

**Insights:**
• Sentiment patterns
• Trading themes
• Educational opportunities`,
            0x9b59b6
        );
    }

    createDataHelpEmbed() {
        return this.embedBuilder.createBasicEmbed(
            '📊 Market Data',
            `**Available Data:**
• Real-time prices
• Daily price changes
• Support/resistance levels
• Historical bars
• Volume data

**Data Sources:**
• Live market feeds
• Technical indicators
• Economic data
• News integration

**Tools Integration:**
• Automatic data fetching
• Context-aware queries
• Multi-asset support
• Real-time updates`,
            0xf39c12
        );
    }

    createExamplesHelpEmbed() {
        return this.embedBuilder.createBasicEmbed(
            '💡 Examples',
            `**Command Examples:**
\`/analyze AAPL technical\`
\`/analyze market comprehensive\`
\`/analyze context risk\`
\`/insights focus:sentiment messages:100\`

**Natural Chat Examples:**
"What's the price of Bitcoin?"
"Give me a technical analysis of SPY"
"What are the risks of trading options?"
"Analyze recent chat for trading themes"

**Conversation Flow:**
1. Ask a question
2. Get brief response
3. Say "expand" for details
4. Continue natural conversation`,
            0xe74c3c
        );
    }

    // ===========================================
    // UTILITY METHODS
    // ===========================================

    getStats() {
        return {
            commandsRegistered: this.commands.size,
            commandsExecuted: this.commandsExecuted,
            commandsSucceeded: this.commandsSucceeded,
            successRate: this.commandsExecuted > 0 ?
                ((this.commandsSucceeded / this.commandsExecuted) * 100).toFixed(2) + '%' :
                '100%'
        };
    }

    resetStats() {
        this.commandsExecuted = 0;
        this.commandsSucceeded = 0;
        logger.info('Command manager statistics reset');
    }

    getAvailableCommands() {
        return Array.from(this.commands.entries()).map(([name, cmd]) => ({
            name: name,
            description: cmd.config.description,
            options: cmd.config.options || []
        }));
    }

    addCommand(name, config) {
        this.registerCommand(name, config);
        logger.info(`Added new command: ${name}`);
    }

    removeCommand(name) {
        if (this.commands.delete(name)) {
            logger.info(`Removed command: ${name}`);
            return true;
        }
        return false;
    }
}

module.exports = CommandManager;