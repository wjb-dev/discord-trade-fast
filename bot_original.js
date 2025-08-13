// // Production-Ready Discord Trading Bot with Enhanced Conversational Features
// // File: bot.js
// // NOTE: This version adds expanded TODOs for ops, scale, safety, and integrations—no implementations.
//
// const {
//     Client,
//     GatewayIntentBits,
//     Events,
//     EmbedBuilder,
//     ActionRowBuilder,
//     ButtonBuilder,
//     ButtonStyle,
//     SlashCommandBuilder,
//     REST,
//     Routes
// } = require('discord.js');
// const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');
// const { HumanMessage } = require('@langchain/core/messages');
// const winston = require('winston');
// const rateLimit = require('express-rate-limit');
// const helmet = require('helmet');
// const compression = require('compression');
// require('dotenv').config();
//
// // TODO(opsec): Add a config validation layer (e.g., zod/yup) to fail fast if required env vars are missing.
// // TODO(opsec): Consider secrets rotation & reading from AWS/GCP secret managers instead of .env in production.
// // TODO(build): Provide sample .env.example with documented variables and safe defaults.
//
// // Production Logger Setup
// const logger = winston.createLogger({
//     level: process.env.LOG_LEVEL || 'info',
//     format: winston.format.combine(
//         winston.format.timestamp(),
//         winston.format.errors({ stack: true }),
//         winston.format.json()
//     ),
//     defaultMeta: { service: 'discord-trading-bot' },
//     transports: [
//         new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
//         new winston.transports.File({ filename: 'logs/combined.log' }),
//         new winston.transports.Console({
//             format: winston.format.combine(
//                 winston.format.colorize(),
//                 winston.format.simple()
//             )
//         })
//     ]
// });
//
// // TODO(obs): Add OpenTelemetry/Prometheus integration for metrics (latency, error_rate, rps, cache_hit_rate, tokens, model_latency).
//
// // Bot Configuration
// const config = {
//     prefix: process.env.BOT_PREFIX || '!',
//     maxResponseLength: 2000,
//     cooldownTime: 3000, // 3 seconds
//     maxRequestsPerMinute: 10,
//     adminRoles: (process.env.ADMIN_ROLES || '').split(',').filter(Boolean),
//     allowedChannels: (process.env.ALLOWED_CHANNELS || '').split(',').filter(Boolean),
//     environment: process.env.NODE_ENV || 'development',
//     // Enhanced features configuration
//     maxHistoryPerChannel: 50,
//     expandableResponseTTL: 300000, // 5 minutes
//     insightChance: 0.05, // 5% chance for periodic insights
//     contextLookback: 10, // Messages to analyze for context
//     // Insights feature configuration
//     insightsRoles: (process.env.INSIGHTS_ROLES || process.env.ADMIN_ROLES || '').split(',').filter(Boolean),
//     maxInsightsMessages: parseInt(process.env.MAX_INSIGHTS_MESSAGES) || 200,
//     insightsMinPermission: process.env.INSIGHTS_MIN_PERMISSION || 'ManageMessages',
//
//     // TODO(services): Add microservice endpoints configuration
//     marketDataService: process.env.MARKET_DATA_SERVICE_URL,
//     // sentimentAnalysisService: process.env.SENTIMENT_SERVICE_URL,
//     // predictionModelService: process.env.PREDICTION_SERVICE_URL,
//     // newsService: process.env.NEWS_SERVICE_URL,
//     // technicalAnalysisService: process.env.TECHNICAL_ANALYSIS_SERVICE_URL,
//     // riskAssessmentService: process.env.RISK_ASSESSMENT_SERVICE_URL,
//
//     // TODO(per-guild): Move guild-specific settings (roles, channels, thresholds, timezone) into a persistent store.
// };
//
// // TODO(scale): Consider Discord sharding for large deployments; externalize all in-memory maps to Redis when sharded.
//
// // Initialize Discord Client with optimized intents
// const client = new Client({
//     intents: [
//         // TODO(privacy): Re-audit minimal intents required; drop anything not needed.
//         GatewayIntentBits.Guilds,
//         GatewayIntentBits.GuildMessages,
//         GatewayIntentBits.MessageContent,
//         GatewayIntentBits.GuildMessageReactions
//     ],
//     presence: {
//         status: 'online',
//         activities: [{
//             name: 'the markets 📈',
//             type: 3 // WATCHING
//         }]
//     }
// });
//
// // Initialize Gemini with production settings
// const model = new ChatGoogleGenerativeAI({
//     modelName: "gemini-2.0-flash",
//     maxOutputTokens: 2048,
//     temperature: 0.7,
//     apiKey: process.env.GOOGLE_API_KEY,
//     maxRetries: 3,
//     timeout: 30000
// });
//
// // TODO(ai): Add fallback model provider (or cached canned responses) for outages/timeouts.
// // TODO(ai): Add per-guild/user quotas and monthly token budgets for cost control.
// // TODO(ai): Log token usage and response latency into metrics.
//
// // Rate limiting and cooldown management
// const userCooldowns = new Map();
// const requestCounts = new Map();
//
// // TODO(scale): Move cooldowns/requestCounts to Redis or another shared store when horizontally scaling.
//
// const commands = new Map();
//
// // TODO(structure): Extract this class into /src/bot/TradingBot.js and split modules (ai, insights, alerts, services, store).
// class TradingBot {
//     constructor() {
//         this.startTime = Date.now();
//         this.messageCount = 0;
//         this.errorCount = 0;
//
//         // Enhanced features
//         this.chatHistory = new Map(); // channelId -> messages
//         this.expandableResponses = new Map(); // messageId -> full content
//         this.contextAnalysis = new Map(); // channelId -> recent context
//
//         // TODO(services): Define/import service clients or typed interfaces before instantiation.
//         // const { MarketDataService } = require('./services/market'); // Example stub import
//         // this.marketDataClient = new MarketDataService(config.marketDataService);
//         this.marketDataClient = new (class _TODO_MarketDataService {
//             // TODO(services): Replace this stub with real implementation.
//             constructor() {}
//         })(config.marketDataService);
//
//         // this.sentimentAnalysisClient = new SentimentAnalysisService(config.sentimentAnalysisService);
//         // this.predictionModelClient = new PredictionModelService(config.predictionModelService);
//         // this.newsClient = new NewsService(config.newsService);
//         // this.technicalAnalysisClient = new TechnicalAnalysisService(config.technicalAnalysisService);
//         // this.riskAssessmentClient = new RiskAssessmentService(config.riskAssessmentService);
//
//         // TODO(cache): Use Redis for distributed cache; in-memory maps for single-node dev.
//         // this.priceCache = new Map();
//         // this.newsCache = new Map();
//         // this.sentimentCache = new Map();
//         // this.technicalIndicatorCache = new Map();
//
//         this.setupCommands();
//         this.startCleanupTimer();
//
//         // TODO(streams): Wire real-time data streams (prices/news/sentiment) with backpressure + reconnection logic.
//         // this.startMarketDataStream();
//         // this.startNewsStream();
//         // this.startSentimentStream();
//     }
//
//     // Cleanup old data periodically
//     startCleanupTimer() {
//         setInterval(() => {
//             this.cleanupExpandableResponses();
//             this.cleanupChatHistory();
//             // TODO(cache): Add periodic cache pruning and eviction stats logging.
//         }, 60000); // Every minute
//     }
//
//     cleanupExpandableResponses() {
//         const now = Date.now();
//         for (const [messageId, data] of this.expandableResponses.entries()) {
//             if (now - data.timestamp > config.expandableResponseTTL) {
//                 this.expandableResponses.delete(messageId);
//             }
//         }
//     }
//
//     cleanupChatHistory() {
//         for (const [channelId, history] of this.chatHistory.entries()) {
//             if (history.length > config.maxHistoryPerChannel) {
//                 history.splice(0, history.length - config.maxHistoryPerChannel);
//             }
//         }
//     }
//
//     // Store chat messages for enhanced context
//     storeMessage(channelId, message) {
//         if (!this.chatHistory.has(channelId)) {
//             this.chatHistory.set(channelId, []);
//         }
//
//         const history = this.chatHistory.get(channelId);
//         history.push({
//             author: message.author.username,
//             content: message.content,
//             timestamp: message.createdTimestamp,
//             isBot: message.author.bot,
//             messageId: message.id
//         });
//
//         // Maintain size limit
//         if (history.length > config.maxHistoryPerChannel) {
//             history.shift();
//         }
//
//         // TODO(privacy): Never persist PII long-term without consent; add “privacy mode” toggle per guild.
//     }
//
//     // Analyze recent chat for trading context
//     analyzeRecentChat(channelId, lookbackMessages = config.contextLookback) {
//         const history = this.chatHistory.get(channelId) || [];
//         const recent = history
//             .filter(msg => !msg.isBot)
//             .slice(-lookbackMessages);
//
//         const mentions = {
//             tickers: new Set(),
//             sentiments: [],
//             questions: [],
//             timeframes: new Set(),
//             topics: new Set()
//         };
//
//         recent.forEach(msg => {
//             const content = msg.content.toLowerCase();
//
//             // Extract tickers (improved regex)
//             const tickerMatches = msg.content.match(/\$[A-Z]{1,6}\b|[A-Z]{2,5}\/[A-Z]{2,5}/g);
//             if (tickerMatches) {
//                 tickerMatches.forEach(ticker => mentions.tickers.add(ticker));
//             }
//
//             // Enhanced sentiment analysis (rule-based)
//             const bullishTerms = /bull|bullish|pump|moon|buy|long|calls|rally|surge|breakout/i;
//             const bearishTerms = /bear|bearish|dump|crash|sell|short|puts|decline|drop|correction/i;
//
//             if (bullishTerms.test(content)) mentions.sentiments.push('bullish');
//             if (bearishTerms.test(content)) mentions.sentiments.push('bearish');
//
//             if (msg.content.includes('?')) mentions.questions.push(msg.content);
//
//             const timeframeTerms = /daily|weekly|monthly|short.?term|long.?term|intraday|swing/i;
//             const topicTerms = /earnings|fed|inflation|gdp|unemployment|rates|crypto|stocks|options|futures/i;
//
//             const timeframeMatch = content.match(timeframeTerms);
//             if (timeframeMatch) mentions.timeframes.add(timeframeMatch[0]);
//
//             const topicMatch = content.match(topicTerms);
//             if (topicMatch) mentions.topics.add(topicMatch[0]);
//         });
//
//         // TODO(ml): Replace/augment rule-based signals with ML classifier scores + confidence.
//         // TODO(social): Add social sentiment correlation (Reddit/Twitter) with debounce and caching.
//
//         return {
//             tickers: Array.from(mentions.tickers),
//             sentiments: mentions.sentiments,
//             questions: mentions.questions.slice(-3),
//             timeframes: Array.from(mentions.timeframes),
//             topics: Array.from(mentions.topics),
//             recentMessageCount: recent.length,
//             overallSentiment: this.calculateOverallSentiment(mentions.sentiments)
//             // TODO(ml): Expose mlSentimentScores, emotionalTone, confidenceLevel, socialSentiments
//         };
//     }
//
//     calculateOverallSentiment(sentiments) {
//         if (sentiments.length === 0) return 'neutral';
//         const bullishCount = sentiments.filter(s => s === 'bullish').length;
//         const bearishCount = sentiments.filter(s => s === 'bearish').length;
//         if (bullishCount > bearishCount) return 'bullish';
//         if (bearishCount > bullishCount) return 'bearish';
//         return 'mixed';
//     }
//
//     setupCommands() {
//         // TODO(commands): Add /setup wizard, /watch, /alert, /levels, /calendar, /earnings, /news, /journal.
//         this.registerCommand('analyze', {
//             description: 'Analyze a trading symbol or market condition',
//             options: [{
//                 name: 'symbol',
//                 description: 'Trading symbol (e.g., AAPL, BTC/USD)',
//                 type: 3, // STRING
//                 required: true
//             }]
//         });
//
//         this.registerCommand('portfolio', {
//             description: 'Get AI insights on portfolio management',
//             options: [{
//                 name: 'strategy',
//                 description: 'Portfolio strategy to analyze',
//                 type: 3,
//                 required: false
//             }]
//         });
//
//         this.registerCommand('market', {
//             description: 'Get current market analysis and trends',
//             options: []
//         });
//
//         this.registerCommand('risk', {
//             description: 'Analyze risk for a specific trade or position',
//             options: [{
//                 name: 'details',
//                 description: 'Trade details for risk analysis',
//                 type: 3,
//                 required: true
//             }]
//         });
//
//         this.registerCommand('insights', {
//             description: 'Analyze recent chat history for trading insights and themes',
//             options: [{
//                 name: 'messages',
//                 description: `Number of recent messages to analyze (default: 50, max: ${config.maxInsightsMessages})`,
//                 type: 4, // INTEGER
//                 required: false
//             }, {
//                 name: 'timeframe',
//                 description: 'Time period to analyze (e.g., "1h", "6h", "1d")',
//                 type: 3, // STRING
//                 required: false
//             }]
//         });
//     }
//
//     registerCommand(name, cfg) {
//         const command = new SlashCommandBuilder()
//             .setName(name)
//             .setDescription(cfg.description);
//
//         cfg.options?.forEach(option => {
//             command.addStringOption(opt =>
//                 opt.setName(option.name)
//                     .setDescription(option.description)
//                     .setRequired(option.required)
//             );
//         });
//
//         // TODO(commands): Add localization and per-guild enabling/disabling toggles.
//         commands.set(name, { builder: command, config: cfg });
//     }
//
//     async deployCommands() {
//         try {
//             const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
//             const commandData = Array.from(commands.values()).map(cmd => cmd.builder.toJSON());
//
//             logger.info(`Deploying ${commandData.length} application commands...`);
//
//             if (config.environment === 'development' && process.env.GUILD_ID) {
//                 await rest.put(
//                     Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
//                     { body: commandData }
//                 );
//                 logger.info('Successfully deployed guild commands!');
//             } else {
//                 await rest.put(
//                     Routes.applicationCommands(process.env.CLIENT_ID),
//                     { body: commandData }
//                 );
//                 logger.info('Successfully deployed global commands!');
//             }
//         } catch (error) {
//             // TODO(retry): Implement limited retries with backoff on Discord rate limit errors.
//             logger.error('Failed to deploy commands:', error);
//         }
//     }
//
//     // Rate limiting check
//     checkRateLimit(userId) {
//         const now = Date.now();
//         const userRequests = requestCounts.get(userId) || { count: 0, resetTime: now + 60000 };
//
//         if (now > userRequests.resetTime) {
//             userRequests.count = 0;
//             userRequests.resetTime = now + 60000;
//         }
//
//         if (userRequests.count >= config.maxRequestsPerMinute) {
//             return false;
//         }
//
//         userRequests.count++;
//         requestCounts.set(userId, userRequests);
//         return true;
//     }
//
//     // Cooldown check
//     checkCooldown(userId) {
//         const cooldownEnd = userCooldowns.get(userId);
//         const now = Date.now();
//
//         if (cooldownEnd && now < cooldownEnd) {
//             return Math.ceil((cooldownEnd - now) / 1000);
//         }
//
//         userCooldowns.set(userId, now + config.cooldownTime);
//         return 0;
//     }
//
//     // Permission check
//     hasPermission(member, requiredRole = null) {
//         if (!requiredRole) return true;
//
//         // TODO(perms): Support role IDs (safer than names), and cache per-guild permission config.
//         return member.roles.cache.some(role =>
//             config.adminRoles.includes(role.name) ||
//             role.name === requiredRole
//         );
//     }
//
//     // Channel check
//     isAllowedChannel(channelId) {
//         if (config.allowedChannels.length === 0) return true;
//         return config.allowedChannels.includes(channelId);
//     }
//
//     // Enhanced AI Query Processing with context awareness
//     async processAIQuery(query, channelId, messageId, context = {}) {
//         try {
//             const chatContext = this.analyzeRecentChat(channelId);
//             const isExpandRequest = /expand|more|details|elaborate/i.test(query);
//
//             // Handle expand requests
//             if (isExpandRequest) {
//                 const expandable = this.expandableResponses.get(messageId);
//                 if (expandable) {
//                     return {
//                         success: true,
//                         content: expandable.content,
//                         type: 'expanded',
//                         timestamp: new Date().toISOString()
//                     };
//                 }
//                 // TODO(ui): If no expansion available, suggest commands that can create one (e.g., /analyze $SYM).
//             }
//
//             // TODO(data): Extract tickers from query and fetch live data, news, TA, sentiment, predictions.
//             // const queryTickers = this.extractTickersFromQuery(query);
//             // const liveData = {};
//             // const marketData = { /* indices, vix, yields, crypto, econ events */ };
//             // let riskAssessment = null;
//
//             // TODO(risk): If trade intent detected, call risk service for structured assessment.
//
//             // Determine response brevity
//             const shouldBeBrief = !context.forceDetailed &&
//                 !isExpandRequest &&
//                 !query.toLowerCase().includes('detailed') &&
//                 !query.toLowerCase().includes('comprehensive');
//
//             let tradingPrompt;
//
//             if (shouldBeBrief) {
//                 tradingPrompt = `You're a sharp trading buddy in a Discord chat. Keep it conversational and brief.
//
// Recent chat context: ${JSON.stringify(chatContext)}
// User query: ${query}
// Context: ${JSON.stringify(context)}
//
// Guidelines:
// - 2-3 sentences max for initial response
// - Reference recent chat context when relevant (tickers: ${chatContext.tickers.join(', ')}, sentiment: ${chatContext.overallSentiment})
// - If there's significant detail to share, end with "💡 Say 'expand' for more details"
// - Always include brief risk note
// - Natural tone for Discord
// `;
//             } else {
//                 tradingPrompt = `You are a professional trading assistant providing detailed analysis.
//
// Recent chat context: ${JSON.stringify(chatContext)}
// User Query: ${query}
// Context: ${JSON.stringify(context)}
//
// Provide comprehensive analysis including:
// - Clear, actionable insights
// - Risk considerations
// - Market context when relevant
// - Technical and fundamental factors
// - Disclaimers about financial advice
// Make it informative but still conversational for Discord chat.`;
//             }
//
//             // TODO(ai): Add guard to truncate overly long prompts for safety and cost control.
//
//             const response = await model.invoke([new HumanMessage(tradingPrompt)]);
//
//             let result = {
//                 success: true,
//                 content: response.content,
//                 timestamp: new Date().toISOString(),
//                 type: shouldBeBrief ? 'brief' : 'detailed',
//                 hasExpansion: false
//                 // TODO(meta): Include liveDataUsed, marketConditions summary, risk level, predictionConfidence
//             };
//
//             // Generate expanded version for brief responses
//             if (shouldBeBrief && response.content.length < 400) {
//                 try {
//                     const expandPrompt = `Provide a detailed explanation for: ${query}
// Chat context: ${JSON.stringify(chatContext)}
// Additional context: ${JSON.stringify(context)}
// Keep it informative but conversational for Discord.`;
//
//                     const expandedResponse = await model.invoke([new HumanMessage(expandPrompt)]);
//
//                     this.expandableResponses.set(messageId, {
//                         content: expandedResponse.content,
//                         timestamp: Date.now(),
//                         originalQuery: query
//                         // TODO(snapshot): Store live data snapshot for reproducible expansions.
//                     });
//
//                     result.hasExpansion = true;
//                 } catch (expandError) {
//                     logger.warn('Failed to generate expansion:', expandError);
//                 }
//             }
//
//             // TODO(analytics): Log query analytics (latency, tokens, type, hasExpansion, userFeedback).
//             return result;
//
//         } catch (error) {
//             // TODO(retry): Consider limited retry for transient AI errors.
//             logger.error('AI query processing failed:', error);
//             throw new Error('Couldn\'t process that right now, try again! 🤖');
//         }
//     }
//
//     // Generate periodic insights based on chat activity
//     async generateChatInsights(channelId) {
//         const history = this.chatHistory.get(channelId) || [];
//         if (history.length < 10) return null;
//
//         const context = this.analyzeRecentChat(channelId, 20);
//
//         // Only generate insights if there's interesting activity
//         if (context.tickers.length === 0 && context.sentiments.length === 0) {
//             return null;
//         }
//
//         // TODO(data): Fetch market conditions, active events, ticker data, unusual activity.
//         // TODO(ctrl): Add suppression windows and per-channel quotas to avoid noise.
//
//         const insightPrompt = `Based on recent chat activity, provide a brief market insight.
//
// Chat analysis: ${JSON.stringify(context)}
//
// Give a 1-2 sentence insight that feels natural to the conversation flow.
// Focus on trends, sentiment, or educational tidbits related to what's been discussed.
// Only respond if there's something genuinely insightful to share.`;
//
//         try {
//             const response = await model.invoke([new HumanMessage(insightPrompt)]);
//
//             if (response.content.length < 50 ||
//                 response.content.toLowerCase().includes('not much') ||
//                 response.content.toLowerCase().includes('nothing specific')) {
//                 return null;
//             }
//
//             // TODO(analytics): Track reactions/replies to estimate usefulness (CTR proxy).
//             return {
//                 content: response.content,
//                 type: 'insight',
//                 timestamp: new Date().toISOString()
//             };
//         } catch (error) {
//             // TODO(obs): Count insight generation failures separately for alerting.
//             return null;
//         }
//     }
//
//     // Create contextual embeds with enhanced styling
//     createContextualEmbed(content, type = 'brief', context = {}, chatContext = {}) {
//         const colors = {
//             brief: 0x00AE86,
//             detailed: 0x0099E1,
//             expanded: 0x0099E1,
//             insight: 0xFF9500,
//             alert: 0xFF4444
//         };
//
//         let title = null;
//         let description = content;
//
//         switch(type) {
//             case 'expanded':
//             case 'detailed':
//                 title = '📊 Detailed Analysis';
//                 break;
//             case 'insight':
//                 title = '💡 Market Insight';
//                 break;
//             case 'alert':
//                 title = '⚠️ Market Alert';
//                 break;
//             default:
//                 break;
//         }
//
//         // TODO(safety): Sanitize description to avoid @everyone/@here mentions and malicious links.
//         const embed = new EmbedBuilder()
//             .setDescription(description)
//             .setColor(colors[type])
//             .setTimestamp();
//
//         if (title) embed.setTitle(title);
//
//         // Add context indicators
//         if (type === 'expanded' || type === 'detailed') {
//             const fields = [];
//
//             if (chatContext.tickers?.length) {
//                 fields.push({
//                     name: '📈 Recently Discussed',
//                     value: chatContext.tickers.slice(0, 5).join(' '),
//                     inline: true
//                 });
//             }
//
//             if (chatContext.overallSentiment && chatContext.overallSentiment !== 'neutral') {
//                 const sentimentEmoji = chatContext.overallSentiment === 'bullish' ? '🐂' :
//                     chatContext.overallSentiment === 'bearish' ? '🐻' : '🔄';
//                 fields.push({
//                     name: `${sentimentEmoji} Chat Sentiment`,
//                     value: chatContext.overallSentiment.charAt(0).toUpperCase() + chatContext.overallSentiment.slice(1),
//                     inline: true
//                 });
//             }
//
//             if (fields.length > 0) {
//                 embed.addFields(fields);
//             }
//         }
//
//         embed.setFooter({
//             text: type === 'expanded' || type === 'detailed' ?
//                 'Detailed Analysis | NFA' :
//                 'Trading Buddy | NFA',
//             iconURL: client.user?.displayAvatarURL()
//         });
//
//         // TODO(ui): Add buttons for “Expand”, “Set alert”, “Watch $SYM”, “DM me”, “Related news”.
//         return embed;
//     }
//
//     createEmbed(title, description, color = 0x00AE86) {
//         // TODO(safety): Apply same sanitization here as contextual embed.
//         return new EmbedBuilder()
//             .setTitle(title)
//             .setDescription(description)
//             .setColor(color)
//             .setTimestamp()
//             .setFooter({
//                 text: 'Trading Bot | Not Financial Advice',
//                 iconURL: client.user?.displayAvatarURL()
//             });
//     }
//
//     createErrorEmbed(message) {
//         return this.createEmbed('❌ Error', message, 0xFF0000);
//     }
//
//     createSuccessEmbed(title, message) {
//         return this.createEmbed(`✅ ${title}`, message, 0x00FF00);
//     }
//
//     // Split long messages
//     splitMessage(content, maxLength = config.maxResponseLength) {
//         if (content.length <= maxLength) return [content];
//
//         const chunks = [];
//         let currentChunk = '';
//         const sentences = content.split(/(?<=[.!?])\s+/);
//
//         for (const sentence of sentences) {
//             if ((currentChunk + sentence).length <= maxLength) {
//                 currentChunk += (currentChunk ? ' ' : '') + sentence;
//             } else {
//                 if (currentChunk) chunks.push(currentChunk);
//                 currentChunk = sentence;
//             }
//         }
//
//         if (currentChunk) chunks.push(currentChunk);
//         return chunks;
//     }
//
//     // Enhanced message handling
//     async handleMessage(message) {
//         const channelId = message.channel.id;
//
//         // Store all messages for context (excluding bots and system)
//         if (!message.author.bot && !message.system) {
//             this.storeMessage(channelId, message);
//         }
//
//         // Don't process bot/system messages
//         if (message.author.bot || message.system) return;
//
//         const content = message.content.toLowerCase().trim();
//
//         // Handle expand requests
//         if (/^(expand|more|details|elaborate)$/i.test(content)) {
//             const messages = await message.channel.messages.fetch({ limit: 10 });
//             const lastBotMessage = messages.find(m =>
//                 m.author.bot &&
//                 m.embeds.length > 0 &&
//                 m.createdTimestamp > message.createdTimestamp - 60000
//             );
//
//             if (lastBotMessage && this.expandableResponses.has(lastBotMessage.id)) {
//                 const expanded = this.expandableResponses.get(lastBotMessage.id);
//                 const chatContext = this.analyzeRecentChat(channelId);
//                 const embed = this.createContextualEmbed(expanded.content, 'expanded', {}, chatContext);
//                 return message.reply({ embeds: [embed] });
//             } else {
//                 return message.reply({
//                     embeds: [this.createEmbed(
//                         '💡 Expand Feature',
//                         'I don\'t have any recent expandable content. Try asking me a trading question first!',
//                         0xFFA500
//                     )]
//                 });
//             }
//         }
//
//         // Check triggers
//         const botMentioned = message.mentions.has(client.user.id);
//         const hasPrefix = message.content.startsWith(config.prefix);
//
//         const casualTriggers = [
//             /what.{0,20}think.{0,20}about/i,
//             /thoughts.{0,20}on/i,
//             /opinion.{0,20}on/i,
//             /analysis.{0,20}of/i,
//             /\$[A-Z]{2,6}/i,
//             /crypto|bitcoin|ethereum|trading|market|stocks/i
//         ];
//
//         const hasCasualTrigger = casualTriggers.some(trigger => trigger.test(message.content));
//
//         if (!botMentioned && !hasPrefix && !hasCasualTrigger) {
//             // Periodic insights (only if chat is active and relevant)
//             if (Math.random() < config.insightChance) {
//                 const insight = await this.generateChatInsights(channelId);
//                 if (insight) {
//                     const embed = this.createContextualEmbed(insight.content, 'insight');
//                     return message.channel.send({ embeds: [embed] });
//                 }
//             }
//             return;
//         }
//
//         // Permission and rate limit checks
//         if (!this.isAllowedChannel(channelId)) {
//             return message.reply({
//                 embeds: [this.createErrorEmbed('This bot is not allowed in this channel.')]
//             });
//         }
//
//         if (!this.checkRateLimit(message.author.id)) {
//             return message.reply({
//                 embeds: [this.createErrorEmbed('Rate limit exceeded. Please wait before making another request.')]
//             });
//         }
//
//         const cooldownLeft = this.checkCooldown(message.author.id);
//         if (cooldownLeft > 0) {
//             return message.reply({
//                 embeds: [this.createErrorEmbed(`Please wait ${cooldownLeft} seconds before your next command.`)]
//             });
//         }
//
//         // Extract query
//         let query = message.content
//             .replace(/<@!?\d+>/g, '') // Remove mentions
//             .replace(config.prefix, '') // Remove prefix
//             .trim();
//
//         if (!query && (botMentioned || hasPrefix)) {
//             // TODO(help): Add interactive buttons (List commands, Setup, Examples).
//             const helpEmbed = this.createEmbed(
//                 '🤖 Trading Bot Help',
//                 `**Usage:**
//                 • Mention me: \`@${client.user.username} analyze AAPL\`
//                 • Use prefix: \`${config.prefix}market trends today\`
//                 • Natural chat: "What do you think about $TSLA?"
//                 • Slash commands: \`/analyze symbol:TSLA\`
//
//                 **Available Commands:**
//                 • \`/analyze\` - Analyze trading symbols
//                 • \`/portfolio\` - Portfolio management advice
//                 • \`/market\` - Market analysis and trends
//                 • \`/risk\` - Risk analysis for trades
//                 • \`/insights\` - Analyze recent chat discussions
//
//                 **Enhanced Features:**
//                 • Brief responses with "expand" option
//                 • Context-aware from recent chat
//                 • Natural conversation triggers
//                 • Periodic market insights
//
//                 **Examples:**
//                 • "What's the outlook for Bitcoin?"
//                 • "Thoughts on $AAPL earnings?"
//                 • "expand" (after any brief response)
//
//                 ⚠️ **Disclaimer:** This is not financial advice. Always do your own research.`
//             );
//
//             return message.reply({ embeds: [helpEmbed] });
//         }
//
//         if (!query && hasCasualTrigger) {
//             query = message.content;
//         }
//
//         if (!query) return;
//
//         // Show typing indicator
//         await message.channel.sendTyping();
//
//         try {
//             const context = {
//                 user: message.author.username,
//                 channel: message.channel.name,
//                 guild: message.guild?.name,
//                 timestamp: message.createdAt.toISOString(),
//                 messageType: botMentioned ? 'mention' : hasPrefix ? 'prefix' : 'casual'
//             };
//
//             const aiResponse = await this.processAIQuery(query, channelId, message.id, context);
//
//             if (aiResponse.success) {
//                 const chatContext = this.analyzeRecentChat(channelId);
//                 const chunks = this.splitMessage(aiResponse.content);
//
//                 for (let i = 0; i < chunks.length; i++) {
//                     const embed = this.createContextualEmbed(
//                         chunks[i],
//                         aiResponse.type,
//                         context,
//                         chatContext
//                     );
//
//                     if (i === 0) {
//                         await message.reply({ embeds: [embed] });
//                     } else {
//                         await message.channel.send({ embeds: [embed] });
//                     }
//                 }
//             }
//
//             this.messageCount++;
//
//             // TODO(analytics): log enhanced query processed with fields (user, query hash, type, expansion flag, len)
//             logger.info(`Enhanced query processed`, {
//                 user: message.author.username,
//                 query: query.substring(0, 100),
//                 type: aiResponse.type,
//                 hasExpansion: aiResponse.hasExpansion,
//                 responseLength: aiResponse.content?.length || 0
//             });
//
//         } catch (error) {
//             this.errorCount++;
//             logger.error('Enhanced message handling error:', error);
//
//             try {
//                 await message.reply({
//                     embeds: [this.createErrorEmbed(
//                         'An error occurred while processing your request. Please try again later.'
//                     )]
//                 });
//             } catch (replyError) {
//                 logger.error('Failed to send error message:', replyError);
//             }
//         }
//     }
//
//     // Chat History Analysis Methods (existing code continues...)
//     async fetchChannelHistory(channel, options = {}) {
//         try {
//             const {
//                 limit = 50,
//                 timeframe = null,
//                 beforeMessageId = null
//             } = options;
//
//             logger.info(`Fetching channel history with limit: ${limit}, timeframe: ${timeframe}`);
//
//             // Calculate time limit if timeframe provided
//             let after = null;
//             if (timeframe) {
//                 const timeframMs = this.parseTimeframe(timeframe);
//                 if (timeframMs) {
//                     after = new Date(Date.now() - timeframMs);
//                     logger.info(`Timeframe filter: messages after ${after.toISOString()}`);
//                 }
//             }
//
//             const fetchOptions = {
//                 limit: Math.min(limit + 10, config.maxInsightsMessages), // Fetch extra to account for filtering
//             };
//
//             if (beforeMessageId) fetchOptions.before = beforeMessageId;
//
//             logger.info(`Fetching messages with options:`, fetchOptions);
//             const messagesCollection = await channel.messages.fetch(fetchOptions);
//             logger.info(`Fetched ${messagesCollection.size} raw messages from Discord`);
//
//             // Convert Discord Collection to Array and then filter
//             const messagesArray = Array.from(messagesCollection.values());
//
//             const filteredMessages = messagesArray
//                 .filter(msg => {
//                     if (msg.author.bot) return false;
//                     if (msg.system) return false;
//
//                     if (after && msg.createdAt < after) return false;
//
//                     if (msg.content.length < 1) return false;
//                     if (msg.content.trim().length === 0) return false;
//
//                     const trimmedContent = msg.content.trim();
//                     if (trimmedContent.length <= 5 && /^[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\s]+$/u.test(trimmedContent)) {
//                         return false;
//                     }
//                     return true;
//                 })
//                 .sort((a, b) => a.createdAt - b.createdAt)
//                 .slice(0, limit)
//                 .map(msg => ({
//                     author: msg.author.username,
//                     content: msg.content,
//                     timestamp: msg.createdAt.toISOString(),
//                     messageId: msg.id
//                 }));
//
//             // TODO(obs): Add sampling logs for debug-only mode to avoid noisy logs in prod.
//             return filteredMessages;
//         } catch (error) {
//             logger.error('Failed to fetch channel history:', error);
//             throw new Error('Unable to fetch channel history');
//         }
//     }
//
//     parseTimeframe(timeframe) {
//         const timeframeRegex = /^(\d+)([hmsd])$/i;
//         const match = timeframe.match(timeframeRegex);
//
//         if (!match) return null;
//
//         const value = parseInt(match[1]);
//         const unit = match[2].toLowerCase();
//
//         const multipliers = {
//             's': 1000,
//             'm': 60 * 1000,
//             'h': 60 * 60 * 1000,
//             'd': 24 * 60 * 60 * 1000
//         };
//
//         return value * (multipliers[unit] || 0);
//     }
//
//     formatChatHistoryForAnalysis(messages, channelName) {
//         if (messages.length === 0) {
//             return 'No relevant messages found in the specified timeframe.';
//         }
//
//         const header = `Chat History Analysis for #${channelName}
// Messages: ${messages.length}
// Timespan: ${messages[0].timestamp} to ${messages[messages.length - 1].timestamp}
//
// Recent Discussion:\n`;
//
//         const messageText = messages.map(msg => {
//             const time = new Date(msg.timestamp).toLocaleTimeString('en-US', {
//                 hour: '2-digit',
//                 minute: '2-digit'
//             });
//             return `[${time}] ${msg.author}: ${msg.content}`;
//         }).join('\n');
//
//         // TODO(privacy): Redact user handles if "compliance/anonymize mode" is enabled.
//         return header + messageText;
//     }
//
//     async generateChatInsights(messages, channelName, context = {}) {
//         try {
//             if (messages.length === 0) {
//                 return {
//                     success: false,
//                     error: 'No messages to analyze'
//                 };
//             }
//
//             const chatHistory = this.formatChatHistoryForAnalysis(messages, channelName);
//
//             const isTestContent = messages.every(msg =>
//                 msg.content.length < 10 ||
//                 ['hello', 'test', 'this', 'is', 'a'].includes(msg.content.toLowerCase())
//             );
//
//             let insightsPrompt;
//
//             if (isTestContent) {
//                 insightsPrompt = `You are analyzing a Discord chat history that appears to be test messages.
//
// ${chatHistory}
//
// Please provide a brief, friendly analysis acknowledging that these are test messages, but still demonstrate the insights feature capabilities.`;
//             } else {
//                 insightsPrompt = `You are an expert financial analyst and trading discussion moderator.
//
// Please analyze the following Discord chat history from a trading/finance community and provide comprehensive insights.
//
// ${chatHistory}
//
// Keep the analysis professional, actionable, and focused on trading/investment insights. Always include appropriate risk disclaimers.`;
//             }
//
//             // TODO(ai): Add prompt templates per guild style (casual/pro) and localization.
//             const response = await model.invoke([new HumanMessage(insightsPrompt)]);
//
//             return {
//                 success: true,
//                 content: response.content,
//                 metadata: {
//                     messagesAnalyzed: messages.length,
//                     timespan: {
//                         start: messages[0]?.timestamp,
//                         end: messages[messages.length - 1]?.timestamp
//                     },
//                     channelName,
//                     participants: [...new Set(messages.map(m => m.author))].length,
//                     isTestContent
//                 }
//             };
//         } catch (error) {
//             logger.error('Chat insights generation failed:', error);
//             throw new Error('Failed to generate chat insights. Please try again.');
//         }
//     }
//
//     // Enhanced permission check for insights feature
//     hasInsightsPermission(member) {
//         if (!member) return false;
//
//         // TODO(perms): Prefer permission bitfields and role IDs; log denied attempts for admins.
//         if (member.permissions.has('Administrator')) return true;
//         if (member.permissions.has(config.insightsMinPermission)) return true;
//
//         const hasInsightsRole = config.insightsRoles.some(role =>
//             member.roles.cache.some(userRole => userRole.name === role)
//         );
//
//         if (hasInsightsRole) return true;
//
//         return config.adminRoles.some(role =>
//             member.roles.cache.some(userRole => userRole.name === role)
//         );
//     }
//
//     // Get bot statistics
//     getStats() {
//         const uptime = Date.now() - this.startTime;
//         return {
//             uptime: Math.floor(uptime / 1000),
//             servers: client.guilds.cache.size,
//             users: client.users.cache.size,
//             messages: this.messageCount,
//             errors: this.errorCount,
//             expandableResponses: this.expandableResponses.size,
//             trackedChannels: this.chatHistory.size,
//             memory: process.memoryUsage()
//
//             // TODO(health): Expose microservice health status and last checked timestamps.
//             // TODO(cache): Include cache sizes and hit/miss metrics if enabled.
//             // TODO(perf): avgResponseTime, modelLatency, dataFetchLatency, successRate.
//         };
//     }
//
//     // TODO(services): Implement service clients and typed interfaces for each microservice.
//
//     // TODO(streams): Implement start/stop handlers with reconnection and backoff.
//     // startMarketDataStream() {}
//     // startNewsStream() {}
//     // startSentimentStream() {}
//
//     // TODO(alerts): Implement trigger logic and routing decisions; support per-user DM subscriptions.
//     // async triggerPriceAlert(priceData) {}
//     // async triggerNewsAlert(news) {}
//     // async triggerSentimentAlert(sentimentData) {}
//
//     // TODO(parse): Robust ticker extraction with symbol map and alias support.
//     // extractTickersFromQuery(query) {}
//
//     // TODO(parse): Trade intent detection (entry/stop/tp).
//     // containsTradeDetails(query) {}
//
//     // TODO(route): Keep a channel→tickers index built from recent chat to route alerts.
//     // async sendAlertToRelevantChannels(message, symbols) {}
//
//     // TODO(analytics): Centralize analytics logging; redact sensitive info.
//     // async logQueryAnalytics(data) {}
//     // async logInsightMetrics(data) {}
//
//     // TODO(cache): Implement cache hit-rate calculations and last-update timestamps.
//     // calculateCacheHitRate() {}
//     // getLastCacheUpdate() {}
// }
//
// // Initialize bot instance
// const bot = new TradingBot();
//
// // Event Handlers
// client.once(Events.ClientReady, async (readyClient) => {
//     logger.info(`🚀 Enhanced Bot online as ${readyClient.user.tag}`);
//     logger.info(`📊 Active in ${client.guilds.cache.size} servers`);
//     logger.info(`👥 Serving ${client.users.cache.size} users`);
//     logger.info(`✨ Enhanced features: Context awareness, Brief+Expand, Natural triggers`);
//
//     // Deploy commands
//     await bot.deployCommands();
//
//     // TODO(boot): Initialize microservice connections with health checks and readiness gating.
//     // logger.info('🔌 Connecting to microservices...');
//     // await bot.initializeMicroservices();
//     // logger.info('✅ Microservices connected');
//
//     // TODO(streams): Start real-time data streams; surface degraded state if not available.
//     // logger.info('📡 Starting real-time data streams...');
//     // await bot.startMarketDataStream();
//     // await bot.startNewsStream();
//     // await bot.startSentimentStream();
//     // logger.info('✅ Real-time streams active');
//
//     // TODO(ai): Warm up model prompts/caches; pre-fetch top-50 watchlist data.
//     // logger.info('🧠 Loading ML models...');
//     // await bot.loadMLModels();
//     // await bot.warmupCaches();
//     // logger.info('✅ ML models ready');
//
//     // TODO(hours): Market hours monitoring with holiday calendar; adjust alert frequency.
//     // await bot.setupMarketHoursMonitoring();
//
//     setInterval(() => {
//         const stats = bot.getStats();
//         logger.info('Bot Statistics:', stats);
//
//         // TODO(obs): Push stats to monitoring dashboard.
//     }, 300000); // Every 5 minutes
//
//     // TODO(cache): Periodic refresh & cleanup jobs aligned to minute boundaries with jitter.
//     // setInterval(async () => {
//     //     await bot.refreshStaleData();
//     //     await bot.cleanupOldCaches();
//     // }, 3600000);
//
//     // TODO(ml): Periodic model retraining triggers (enqueue event to pipeline, not in-bot training).
//     // setInterval(async () => {
//     //     await bot.triggerModelRetraining();
//     // }, 86400000);
// });
//
// // Enhanced message handling
// client.on(Events.MessageCreate, async (message) => {
//     // TODO(safety): Add allowlist of guilds/channels in prod; ignore DMs unless explicitly supported.
//     await bot.handleMessage(message);
// });
//
// // Handle slash commands (existing code continues...)
// client.on(Events.InteractionCreate, async (interaction) => {
//     if (!interaction.isChatInputCommand()) return;
//
//     try {
//         const { commandName, options } = interaction;
//
//         if (!bot.isAllowedChannel(interaction.channel.id)) {
//             await interaction.reply({
//                 embeds: [bot.createErrorEmbed('This bot is not allowed in this channel.')],
//                 ephemeral: true
//             });
//             return;
//         }
//
//         if (!bot.checkRateLimit(interaction.user.id)) {
//             await interaction.reply({
//                 embeds: [bot.createErrorEmbed('Rate limit exceeded. Please wait before making another request.')],
//                 ephemeral: true
//             });
//             return;
//         }
//
//         await interaction.deferReply();
//
//         let query = '';
//         let context = {
//             command: commandName,
//             user: interaction.user.username,
//             channel: interaction.channel.name,
//             guild: interaction.guild?.name,
//             forceDetailed: true // Slash commands should be detailed
//         };
//
//         switch (commandName) {
//             case 'analyze':
//                 const symbol = options.getString('symbol');
//                 query = `Provide a detailed technical and fundamental analysis of ${symbol}. Include recent price movements, key support/resistance levels, and outlook.`;
//                 context.symbol = symbol;
//                 // TODO(cmd:analyze): Add buttons: "Set alert", "Watch", "Related news".
//                 break;
//
//             case 'portfolio':
//                 const strategy = options.getString('strategy') || 'general portfolio management';
//                 query = `Provide comprehensive portfolio management advice for: ${strategy}. Include diversification strategies, risk management, and current market considerations.`;
//                 context.strategy = strategy;
//                 // TODO(cmd:portfolio): Offer “examples” button and DM export.
//                 break;
//
//             case 'market':
//                 query = 'Provide current market analysis including major trends, sector performance, economic indicators, and outlook for the coming period.';
//                 // TODO(cmd:market): Include econ calendar snapshot for next 48h if available.
//                 break;
//
//             case 'risk':
//                 const details = options.getString('details');
//                 query = `Perform a comprehensive risk analysis for: ${details}. Include potential risks, mitigation strategies, and position sizing recommendations.`;
//                 context.tradeDetails = details;
//                 // TODO(cmd:risk): Provide ATR-based size example if symbol/timeframe present.
//                 break;
//
//             case 'insights':
//                 if (!bot.hasInsightsPermission(interaction.member)) {
//                     await interaction.editReply({
//                         embeds: [bot.createErrorEmbed(
//                             'You need elevated permissions to use the chat insights feature. ' +
//                             'Please contact a moderator or admin.'
//                         )]
//                     });
//                     return;
//                 }
//
//                 const messageLimit = Math.min(options.getInteger('messages') || 50, config.maxInsightsMessages);
//                 const timeframe = options.getString('timeframe');
//
//                 try {
//                     const messages = await bot.fetchChannelHistory(interaction.channel, {
//                         limit: messageLimit,
//                         timeframe: timeframe
//                     });
//
//                     if (messages.length === 0) {
//                         await interaction.editReply({
//                             embeds: [bot.createErrorEmbed(
//                                 'No suitable messages found for analysis. Try expanding the timeframe or message count.'
//                             )]
//                         });
//                         return;
//                     }
//
//                     const insights = await bot.generateChatInsights(
//                         messages,
//                         interaction.channel.name,
//                         {
//                             requestedBy: interaction.user.username,
//                             guild: interaction.guild?.name
//                         }
//                     );
//
//                     if (insights.success) {
//                         const chunks = bot.splitMessage(insights.content);
//
//                         const headerEmbed = bot.createEmbed(
//                             '🧠 Chat Insights Analysis',
//                             `**Channel:** #${interaction.channel.name}
//                             **Messages Analyzed:** ${insights.metadata.messagesAnalyzed}
//                             **Participants:** ${insights.metadata.participants}
//                             **Requested by:** ${interaction.user.username}`,
//                             0x9B59B6
//                         );
//
//                         await interaction.editReply({ embeds: [headerEmbed] });
//
//                         for (let i = 0; i < chunks.length; i++) {
//                             const embed = bot.createEmbed(
//                                 i === 0 ? '📊 Analysis Results' : `Analysis (${i + 1}/${chunks.length})`,
//                                 chunks[i],
//                                 0x9B59B6
//                             );
//
//                             await interaction.followUp({ embeds: [embed] });
//                         }
//
//                         const disclaimerEmbed = bot.createEmbed(
//                             '⚠️ Important Disclaimer',
//                             'This analysis is based on community discussion and AI interpretation. ' +
//                             'It should not be considered as financial advice. Always conduct your own research ' +
//                             'and consult with qualified financial advisors before making investment decisions.',
//                             0xFFA500
//                         );
//
//                         await interaction.followUp({ embeds: [disclaimerEmbed] });
//
//                         bot.messageCount++;
//
//                         logger.info(`Slash command insights processed`, {
//                             command: commandName,
//                             user: interaction.user.username,
//                             channel: interaction.channel.name,
//                             messagesAnalyzed: insights.metadata?.messagesAnalyzed || 0,
//                             participants: insights.metadata?.participants || 0
//                         });
//
//                         return;
//                     } else {
//                         await interaction.editReply({
//                             embeds: [bot.createErrorEmbed(insights.error || 'Failed to generate insights')]
//                         });
//                         return;
//                     }
//                 } catch (error) {
//                     logger.error('Slash command insights error:', error);
//                     await interaction.editReply({
//                         embeds: [bot.createErrorEmbed(
//                             'Failed to analyze chat history. Please try again with a smaller timeframe or message count.'
//                         )]
//                     });
//                     return;
//                 }
//
//             default:
//                 await interaction.editReply({
//                     embeds: [bot.createErrorEmbed('Unknown command.')]
//                 });
//                 return;
//         }
//
//         if (commandName === 'insights') return;
//
//         const aiResponse = await bot.processAIQuery(query, interaction.channel.id, interaction.id, context);
//
//         if (aiResponse.success) {
//             const chatContext = bot.analyzeRecentChat(interaction.channel.id);
//             const chunks = bot.splitMessage(aiResponse.content);
//
//             const embed = bot.createContextualEmbed(
//                 chunks[0],
//                 aiResponse.type,
//                 context,
//                 chatContext
//             );
//
//             embed.setTitle(`📊 ${commandName.charAt(0).toUpperCase() + commandName.slice(1)} Results`);
//
//             await interaction.editReply({ embeds: [embed] });
//
//             for (let i = 1; i < chunks.length; i++) {
//                 const followUpEmbed = bot.createContextualEmbed(
//                     chunks[i],
//                     aiResponse.type,
//                     context,
//                     chatContext
//                 );
//
//                 followUpEmbed.setTitle(`Results (${i + 1}/${chunks.length})`);
//
//                 await interaction.followUp({ embeds: [followUpEmbed] });
//             }
//         }
//
//         bot.messageCount++;
//
//         logger.info(`Enhanced slash command processed`, {
//             command: commandName,
//             user: interaction.user.username,
//             type: aiResponse.type,
//             hasExpansion: aiResponse.hasExpansion,
//             options: Object.fromEntries(
//                 interaction.options.data.map(opt => [opt.name, opt.value])
//             )
//         });
//
//     } catch (error) {
//         bot.errorCount++;
//         logger.error('Slash command error:', error);
//
//         try {
//             const errorEmbed = bot.createErrorEmbed(
//                 'An error occurred while processing your command. Please try again later.'
//             );
//
//             if (interaction.deferred) {
//                 await interaction.editReply({ embeds: [errorEmbed] });
//             } else {
//                 await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
//             }
//         } catch (replyError) {
//             logger.error('Failed to send slash command error:', replyError);
//         }
//     }
// });
//
// // Error event handlers
// client.on(Events.Error, error => {
//     // TODO(obs): Detect Discord WebSocket close codes and categorize (rate limit, network, auth).
//     logger.error('Discord client error:', error);
// });
//
// client.on(Events.Warn, warning => {
//     logger.warn('Discord client warning:', warning);
// });
//
// // Process error handlers
// process.on('unhandledRejection', (reason, promise) => {
//     // TODO(obs): Report to error tracker (Sentry/Rollbar) with redaction.
//     logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
// });
//
// process.on('uncaughtException', (error) => {
//     logger.error('Uncaught Exception:', error);
//     // TODO(ops): Signal liveness probe fail (if in k8s) before exit.
//     setTimeout(() => process.exit(1), 1000);
// });
//
// // Graceful shutdown
// async function gracefulShutdown(signal) {
//     logger.info(`${signal} received, shutting down gracefully...`);
//
//     try {
//         // TODO(streams): Stop data streams with timeouts and ensure idempotency.
//         // await bot.stopMarketDataStream();
//         // await bot.stopNewsStream();
//         // await bot.stopSentimentStream();
//
//         // TODO(cache): Save cache metadata and ML model states if needed.
//         // await bot.saveCacheData();
//         // await bot.saveMLModelStates();
//
//         // TODO(services): Close microservice connections.
//         // await bot.closeMicroserviceConnections();
//
//         client.destroy();
//         logger.info('Discord client destroyed');
//
//         // TODO(datastores): Close DB and message queue connections (with error suppression).
//         // await bot.closeDatabase();
//         // await bot.closeMessageQueue();
//
//         logger.info('Graceful shutdown completed');
//         process.exit(0);
//     } catch (error) {
//         logger.error('Error during shutdown:', error);
//         process.exit(1);
//     }
// }
//
// process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
// process.on('SIGINT', () => gracefulShutdown('SIGINT'));
//
// // Create logs directory if it doesn't exist
// const fs = require('fs');
// if (!fs.existsSync('logs')) {
//     // TODO(ops): Ensure writable volume in container; consider log shipping to stdout only in k8s.
//     fs.mkdirSync('logs');
// }
//
// // Login to Discord
// client.login(process.env.DISCORD_TOKEN).catch(error => {
//     // TODO(auth): Detect invalid token vs. network failures; exponential backoff + exit on unrecoverable.
//     logger.error('Failed to login to Discord:', error);
//     process.exit(1);
// });
//
// // Health check endpoint (if needed for deployment)
// if (process.env.ENABLE_HEALTH_CHECK === 'true') {
//     const express = require('express');
//     const app = express();
//
//     app.use(helmet());
//     app.use(compression());
//
//     // TODO(ops): Add /ready and /live endpoints; include dependency checks (Discord ws, services).
//     // TODO(rate): Apply express-rate-limit to protect public endpoints in shared hosting.
//     app.get('/health', (req, res) => {
//         const stats = bot.getStats();
//         res.json({
//             status: 'healthy',
//             timestamp: new Date().toISOString(),
//             stats
//         });
//     });
//
//     const port = process.env.HEALTH_CHECK_PORT || 3000;
//     app.listen(port, () => {
//         logger.info(`Health check server running on port ${port}`);
//     });
// }
//
// module.exports = { client, bot, logger };
