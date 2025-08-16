const {SlashCommandBuilder, REST, Routes} = require("discord.js");
const constants = require('./src/config/constants');

// Initialize command storage
const commands = new Map();
const requestCounts = new Map();
const userCooldowns = new Map();

module.exports = {
    setupCommands() {
        // TODO(commands): Add /setup wizard, /watch, /alert, /levels, /calendar, /earnings, /news, /journal.
        this.registerCommand('analyze', {
            description: 'Analyze a trading symbol or market condition',
            options: [{
                name: 'symbol',
                description: 'Trading symbol (e.g., AAPL, BTC/USD)',
                type: 3, // STRING
                required: true
            }]
        });

        this.registerCommand('portfolio', {
            description: 'Get AI insights on portfolio management',
            options: [{
                name: 'strategy',
                description: 'Portfolio strategy to analyze',
                type: 3,
                required: false
            }]
        });

        this.registerCommand('market', {
            description: 'Get current market analysis and trends',
            options: []
        });

        this.registerCommand('risk', {
            description: 'Analyze risk for a specific trade or position',
            options: [{
                name: 'details',
                description: 'Trade details for risk analysis',
                type: 3,
                required: true
            }]
        });

        this.registerCommand('insights', {
            description: 'Analyze recent chat history for trading insights and themes',
            options: [{
                name: 'messages',
                description: `Number of recent messages to analyze (default: 50, max: ${constants.DISCORD.MAX_INSIGHTS_MESSAGES})`,
                type: 4, // INTEGER
                required: false
            }, {
                name: 'timeframe',
                description: 'Time period to analyze (e.g., "1h", "6h", "1d")',
                type: 3, // STRING
                required: false
            }]
        });
    },

    registerCommand(name, cfg) {
        const command = new SlashCommandBuilder()
            .setName(name)
            .setDescription(cfg.description);

        cfg.options?.forEach(option => {
            command.addStringOption(opt =>
                opt.setName(option.name)
                    .setDescription(option.description)
                    .setRequired(option.required)
            );
        });

        // TODO(commands): Add localization and per-guild enabling/disabling toggles.
        commands.set(name, { builder: command, config: cfg });
    },

    async deployCommands() {
        try {
            const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
            const commandData = Array.from(commands.values()).map(cmd => cmd.builder.toJSON());

            console.log(`Deploying ${commandData.length} application commands...`);

            if (process.env.NODE_ENV === 'development' && process.env.GUILD_ID) {
                await rest.put(
                    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
                    { body: commandData }
                );
                console.log('Successfully deployed guild commands!');
            } else {
                await rest.put(
                    Routes.applicationCommands(process.env.CLIENT_ID),
                    { body: commandData }
                );
                console.log('Successfully deployed global commands!');
            }
        } catch (error) {
            // TODO(retry): Implement limited retries with backoff on Discord rate limit errors.
            console.error('Failed to deploy commands:', error);
        }
    },

    // Rate limiting check
    checkRateLimit(userId) {
        const now = Date.now();
        const userRequests = requestCounts.get(userId) || { count: 0, resetTime: now + constants.TIME.ONE_MINUTE };

        if (now > userRequests.resetTime) {
            userRequests.count = 0;
            userRequests.resetTime = now + constants.TIME.ONE_MINUTE;
        }

        if (userRequests.count >= constants.RATE_LIMITS.MAX_REQUESTS_PER_MINUTE) {
            return false;
        }

        userRequests.count++;
        requestCounts.set(userId, userRequests);
        return true;
    },

    // Cooldown check
    checkCooldown(userId) {
        const cooldownEnd = userCooldowns.get(userId);
        const now = Date.now();

        if (cooldownEnd && now < cooldownEnd) {
            return Math.ceil((cooldownEnd - now) / constants.TIME.ONE_SECOND);
        }

        userCooldowns.set(userId, now + constants.RATE_LIMITS.COOLDOWN_TIME);
        return 0;
    },

    startCleanupTimer() {
        setInterval(() => {
            this.cleanupExpandableResponses();
            this.cleanupChatHistory();
            // TODO(cache): Add periodic cache pruning and eviction stats logging.
        }, constants.TIME.ONE_MINUTE); // Every minute
    },

    cleanupExpandableResponses() {
        const now = Date.now();
        for (const [messageId, data] of this.expandableResponses.entries()) {
            if (now - data.timestamp > constants.CACHE_TTL.EXPANDABLE_RESPONSES) {
                this.expandableResponses.delete(messageId);
            }
        }
    },

    cleanupChatHistory() {
        for (const [channelId, history] of this.chatHistory.entries()) {
            if (history.length > constants.MEMORY.MAX_MESSAGES_PER_CHANNEL) {
                history.splice(0, history.length - constants.MEMORY.MAX_MESSAGES_PER_CHANNEL);
            }
        }
    },

    // Store chat messages for enhanced context
    storeMessage(channelId, message) {
        if (!this.chatHistory.has(channelId)) {
            this.chatHistory.set(channelId, []);
        }

        const history = this.chatHistory.get(channelId);
        history.push({
            author: message.author.username,
            content: message.content,
            timestamp: message.createdTimestamp,
            isBot: message.author.bot,
            messageId: message.id
        });

        // Maintain size limit
        if (history.length > constants.MEMORY.MAX_MESSAGES_PER_CHANNEL) {
            history.shift();
        }

        // TODO(privacy): Never persist PII long-term without consent; add “privacy mode” toggle per guild.
    },

    // Analyze recent chat for trading context
    analyzeRecentChat(channelId, lookbackMessages = constants.CONTEXT.CONTEXT_LOOKBACK) {
        const history = this.chatHistory.get(channelId) || [];
        const recent = history
            .filter(msg => !msg.isBot)
            .slice(-lookbackMessages);

        const mentions = {
            tickers: new Set(),
            sentiments: [],
            questions: [],
            timeframes: new Set(),
            topics: new Set()
        };

        recent.forEach(msg => {
            const content = msg.content.toLowerCase();

            // Extract tickers (improved regex)
            const tickerMatches = msg.content.match(/\$[A-Z]{1,6}\b|[A-Z]{2,5}\/[A-Z]{2,5}/g);
            if (tickerMatches) {
                tickerMatches.forEach(ticker => mentions.tickers.add(ticker));
            }

            // Enhanced sentiment analysis (rule-based)
            const bullishTerms = /bull|bullish|pump|moon|buy|long|calls|rally|surge|breakout/i;
            const bearishTerms = /bear|bearish|dump|crash|sell|short|puts|decline|drop|correction/i;

            if (bullishTerms.test(content)) mentions.sentiments.push('bullish');
            if (bearishTerms.test(content)) mentions.sentiments.push('bearish');

            if (msg.content.includes('?')) mentions.questions.push(msg.content);

            const timeframeTerms = /daily|weekly|monthly|short.?term|long.?term|intraday|swing/i;
            const topicTerms = /earnings|fed|inflation|gdp|unemployment|rates|crypto|stocks|options|futures/i;

            const timeframeMatch = content.match(timeframeTerms);
            if (timeframeMatch) mentions.timeframes.add(timeframeMatch[0]);

            const topicMatch = content.match(topicTerms);
            if (topicMatch) mentions.topics.add(topicMatch[0]);
        });

        // TODO(ml): Replace/augment rule-based signals with ML classifier scores + confidence.
        // TODO(social): Add social sentiment correlation (Reddit/Twitter) with debounce and caching.

        return {
            tickers: Array.from(mentions.tickers),
            sentiments: mentions.sentiments,
            questions: mentions.questions.slice(-3),
            timeframes: Array.from(mentions.timeframes),
            topics: Array.from(mentions.topics),
            recentMessageCount: recent.length,
            overallSentiment: this.calculateOverallSentiment(mentions.sentiments)
            // TODO(ml): Expose mlSentimentScores, emotionalTone, confidenceLevel, socialSentiments
        };
    },


}