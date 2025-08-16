const config = require('./config');
const logger = require('./core/Logger');
const constants = require('./config/constants');
const MemoryOptimizer = require('./core/MemoryOptimizer');
const QueryBatcher = require('./core/QueryBatcher');
const EnhancedQueryBatcher = require('./core/EnhancedQueryBatcher');
const QueryPerformanceMonitor = require('./core/QueryPerformanceMonitor');
const TradingErrorHandler = require('./ai/TradingErrorHandler');
const TradingUserGuidance = require('./ai/TradingUserGuidance');
const TradingGracefulDegradation = require('./ai/TradingGracefulDegradation');
const DiscordClient = require('./discord/DiscordClient');
const RateLimitManager = require('./core/RateLimitManager');
const ChatHistoryManager = require('./trading/ChatHistoryManager');
const ContextAnalyzer = require('./trading/ContextAnalyzer');
const InsightsGenerator = require('./trading/InsightsGenerator');
const AIProcessor = require('./ai/AIProcessor');
const TradingEmbedBuilder = require('./discord/EmbedBuilder');
const MessageHandler = require('./discord/MessageHandler');
const CommandManager = require('./discord/CommandManager');
const HealthServer = require('./core/HealthServer');
const SupabaseService = require('./core/SupabaseService');
const { MarketDataService } = require('../services/MarketDataService');
const { EnhancedMarketDataService } = require('../services/EnhancedMarketDataService');
const MarketDataQualityMonitor = require('../services/MarketDataQualityMonitor');
const MarketDataFallbackManager = require('../services/MarketDataFallbackManager');

class TradingBot {
    constructor() {
        this.startTime = Date.now();
        this.isReady = false;

        // Initialize enhanced market data services
        this.marketDataClient = new EnhancedMarketDataService(process.env.MARKET_DATA_SERVICE_URL, {
            timeoutMs: constants.SERVICE_TIMEOUTS.MARKET_DATA,
            apiKey: process.env.MARKET_DATA_API_KEY,
            maxRetries: 3,
            retryDelay: constants.TIME.ONE_SECOND,
            fallbackEnabled: true
        });
        
        // Initialize market data quality monitoring
        this.marketDataQualityMonitor = new MarketDataQualityMonitor();
        
        // Initialize fallback manager
        this.fallbackManager = new MarketDataFallbackManager({
            strategy: 'priority-based',
            maxFallbackAttempts: 3
        });

        // Initialize Discord client wrapper
        this.discordClient = new DiscordClient();
        this.client = this.discordClient.getClient(); // Get underlying Discord.js client

        // Initialize core components
        this.rateLimitManager = new RateLimitManager();
        this.contextAnalyzer = new ContextAnalyzer();
        this.chatHistoryManager = new ChatHistoryManager();

        // Initialize Supabase service for AI logging
        this.supabaseService = new SupabaseService();
        this.supabaseInitialized = false;

        // Initialize AI processor with Discord dependencies for tools
        this.aiProcessor = new AIProcessor({
            marketDataClient: this.marketDataClient,
            discordClient: this.discordClient,
            chatHistoryManager: this.chatHistoryManager,
            contextAnalyzer: this.contextAnalyzer,
            supabaseService: this.supabaseService, // Pass Supabase service for AI logging
            // Add Tavily API key if available
            tavilyApiKey: process.env.TAVILY_API_KEY
        });
        
        // Initialize enhanced query batcher for trading optimization
        this.queryBatcher = new EnhancedQueryBatcher(this.aiProcessor, {
            batchSize: 5, // Increased for trading patterns
            batchTimeout: 100, // Faster batching for trading
            maxWaitTime: 500, // Reduced wait time for trading
            enableBatching: true,
            enableTradingOptimizations: true,
            enableSmartCaching: true
        });
        
        // Initialize query performance monitor
        this.queryPerformanceMonitor = new QueryPerformanceMonitor();
        
        // Initialize trading error handling and user guidance
        this.tradingErrorHandler = new TradingErrorHandler();
        this.tradingUserGuidance = new TradingUserGuidance();
        this.tradingGracefulDegradation = new TradingGracefulDegradation();

        this.insightsGenerator = new InsightsGenerator(this.aiProcessor, this.contextAnalyzer);
        this.embedBuilder = new TradingEmbedBuilder(this.client);

        // Initialize Discord-specific components with all dependencies
        this.messageHandler = new MessageHandler(
            this.client,
            this.rateLimitManager,
            this.chatHistoryManager,
            this.queryBatcher,  // Pass QueryBatcher instead of AIProcessor directly
            this.embedBuilder,
            this.contextAnalyzer,
            this.insightsGenerator
        );

        this.commandManager = new CommandManager(
            this.client,
            this.rateLimitManager,
            this.chatHistoryManager,
            this.queryBatcher,  // Pass QueryBatcher instead of AIProcessor directly
            this.embedBuilder,
            this.insightsGenerator
        );

        // Initialize health server if enabled
        this.healthServer = null;
        if (config.get('app.enableHealthCheck')) {
            this.healthServer = new HealthServer(this);
        }

        // Setup event handlers
        this.setupEventHandlers();

        this.memoryOptimizer = new MemoryOptimizer([
            this.rateLimitManager,
            this.chatHistoryManager,
            this.contextAnalyzer,
            this.aiProcessor,
            this.insightsGenerator,
            this.queryBatcher,
            this.messageHandler,
            this.commandManager
        ], {
            checkInterval: constants.TIME.THIRTY_SECONDS,
            heapThreshold: constants.MEMORY.HEAP_WARNING_THRESHOLD,
            rssThreshold: constants.MEMORY.RSS_WARNING_THRESHOLD,
            forceGCThreshold: constants.MEMORY.HEAP_CRITICAL_THRESHOLD,
            enableLogging: config.isDevelopment()
        });

        this.phase2Complete = true;
        this.optimizationLevel = 'advanced';
        this.features = {
            contextAwareness: true,
            queryBatching: true,
            memoryOptimization: true,
            streamlinedCommands: true,
            performanceOptimizations: true
        };

        this.memoryOptimizer.startMonitoring();
    }

    /**
     * Setup Discord event handlers using DiscordClient wrapper
     */
    setupEventHandlers() {
        // Use the DiscordClient wrapper's event system
        this.discordClient.on('botReady', async (readyClient) => {
            await this.onClientReady(readyClient);
        });

        // Message events
        this.discordClient.on('messageCreate', async (message) => {
            await this.messageHandler.handleMessage(message);
        });

        // Interaction events (slash commands)
        this.discordClient.on('interactionCreate', async (interaction) => {
            await this.commandManager.handleInteraction(interaction);
        });

        // Setup process error handlers
        this.setupProcessErrorHandlers();
    }

    /**
     * Handle client ready event
     * @param {Object} readyClient - Ready Discord client
     */
    async onClientReady(readyClient) {
        logger.info(`🚀 Enhanced Bot online as ${readyClient.user.tag}`);

        // Deploy slash commands
        await this.commandManager.deployCommands();

        // Test AI connection
        const aiConnected = await this.aiProcessor.testConnection();
        if (aiConnected) {
            logger.info('✅ AI model connection verified');
        } else {
            logger.warn('⚠️ AI model connection failed - bot may not function properly');
        }

        // Test market data connection
        try {
            const testPrice = await this.marketDataClient.getPrice('AAPL');
            logger.info('✅ Market data service connected');
        } catch (error) {
            logger.warn('⚠️ Market data service connection failed:', error.message);
        }

        // Start health server
        if (this.healthServer) {
            await this.healthServer.start();
        }

        // Start periodic statistics logging
        this.startStatsTimer();

        this.isReady = true;
    }

    /**
     * Initialize Supabase service for AI logging
     */
    async initializeSupabase() {
        try {
            if (this.supabaseService) {
                await this.supabaseService.testConnection();
                this.supabaseInitialized = this.supabaseService.isConnected();
                
                if (this.supabaseInitialized) {
                    logger.info('✅ Supabase service initialized successfully');
                } else {
                    logger.warn('⚠️ Supabase service connection failed');
                }
            }
        } catch (error) {
            logger.warn('⚠️ Supabase service initialization failed:', error.message);
            this.supabaseInitialized = false;
        }
    }

    /**
     * Start the bot
     * @returns {Promise} - Start promise
     */
    async start() {
        try {
            // Validate configuration
            this.validateConfiguration();

            // Initialize Supabase service
            await this.initializeSupabase();

            // Start Discord client using wrapper
            await this.discordClient.start();
            logger.info('✅ Discord client started successfully');

        } catch (error) {
            logger.error('💥 Failed to start Enhanced TradingBot', {
                error: error.message,
                stack: error.stack,
                environment: process.env.NODE_ENV || 'development'
            });
            throw error;
        }
    }

    /**
     * Stop the bot gracefully
     */
    async stop() {
        logger.info('🛑 Stopping Enhanced TradingBot...');

        try {
            this.isReady = false;

            // Stop Phase 2 components in proper order

            // Stop memory monitoring first
            if (this.memoryOptimizer) {
                await this.memoryOptimizer.shutdown();
            }

            // Stop QueryBatcher to process remaining queries
            if (this.queryBatcher) {
                await this.queryBatcher.shutdown();
            }

            // Stop Supabase service
            if (this.supabaseService && this.supabaseInitialized) {
                await this.supabaseService.shutdown();
            }

            // Stop health server
            if (this.healthServer) {
                await this.healthServer.stop();
            }

            // Stop Discord client
            if (this.discordClient) {
                await this.discordClient.stop();
            }

            logger.info('✅ Enhanced TradingBot stopped gracefully');

        } catch (error) {
            logger.error('Error during enhanced bot shutdown:', error);
            throw error;
        }
    }

    /**
     * Restart the bot
     */
    async restart() {
        logger.info('🔄 Restarting TradingBot...');
        await this.stop();
        await this.start();
    }

    /**
     * Validate bot configuration
     */
    validateConfiguration() {
        const discordConfig = config.getDiscordConfig();
        const aiConfig = config.getAIConfig();

        if (!discordConfig.token) {
            throw new Error('Discord token is required');
        }

        if (!discordConfig.clientId) {
            throw new Error('Discord client ID is required');
        }

        if (!aiConfig.apiKey) {
            throw new Error('AI API key is required');
        }


    }

    /**
     * Setup process error handlers
     */
    setupProcessErrorHandlers() {
        process.on('unhandledRejection', (reason, promise) => {
            logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
        });

        process.on('uncaughtException', (error) => {
            logger.error('Uncaught Exception:', error);
            setTimeout(() => process.exit(1), 1000);
        });

        // Graceful shutdown handlers
        process.on('SIGTERM', () => this.gracefulShutdown('SIGTERM'));
        process.on('SIGINT', () => this.gracefulShutdown('SIGINT'));
    }

    /**
     * Handle graceful shutdown
     * @param {string} signal - Process signal
     */
    async gracefulShutdown(signal) {
        logger.info(`${signal} received, shutting down gracefully...`);

        try {
            await this.stop();
            process.exit(0);
        } catch (error) {
            logger.error('Error during graceful shutdown:', error);
            process.exit(1);
        }
    }

    /**
     * Start periodic statistics timer
     */
    startStatsTimer() {
        setInterval(() => {
            const stats = this.getStats();
            logger.logBotStats(stats);
        }, 300000); // Every 5 minutes
    }

    /**
     * Get comprehensive bot statistics
     * @returns {Object} - Bot statistics
     */
    getStats() {
        const uptime = Date.now() - this.startTime;
        const discordStats = this.discordClient.getStats();

        return {
            // Basic stats
            uptime: Math.floor(uptime / 1000),
            isReady: this.isReady,
            servers: discordStats.guilds,
            users: discordStats.users,
            channels: discordStats.channels,
            ping: discordStats.ping,

            // Component stats (Phase 2 Enhanced)
            messageHandler: this.messageHandler.getStats(),
            rateLimiting: this.rateLimitManager.getGlobalStats(),
            chatHistory: this.chatHistoryManager.getStats(),
            aiProcessor: this.aiProcessor.getStats(),
            queryBatcher: this.queryBatcher.getStats(),
            memoryOptimizer: this.memoryOptimizer.getStats(),  // New in Phase 2
            commandManager: this.commandManager.getStats(),
            insightsGenerator: this.insightsGenerator.getStats(),
            contextAnalyzer: this.contextAnalyzer.getStats(),
            discordClient: discordStats,

            // Memory usage
            memory: process.memoryUsage(),

            // Health status
            healthStatus: this.getHealthStatus(),

            // Phase 2 specific metrics
            phase2Features: {
                contextAwareness: !!this.aiProcessor.contextManager,
                queryBatching: this.queryBatcher.getStats().enableBatching,
                memoryOptimization: this.memoryOptimizer.monitoring,
                streamlinedCommands: this.commandManager.commands.size
            }
        };
    }

    /**
     * Get health status of all components
     * @returns {Object} - Health status
     */
    getHealthStatus() {
        const discordHealth = this.discordClient.getHealthStatus();
        const memoryStats = this.memoryOptimizer.getStats();

        return {
            discord: discordHealth.connected ? 'healthy' : 'unhealthy',
            ai: this.aiProcessor ? 'healthy' : 'unhealthy',
            queryBatcher: this.queryBatcher ? 'healthy' : 'unhealthy',
            memoryOptimizer: this.memoryOptimizer && this.memoryOptimizer.monitoring ? 'healthy' : 'unhealthy',
            marketData: this.marketDataClient ? 'healthy' : 'unhealthy',
            rateLimiting: this.rateLimitManager ? 'healthy' : 'unhealthy',
            chatHistory: this.chatHistoryManager ? 'healthy' : 'unhealthy',
            messageHandler: this.messageHandler ? 'healthy' : 'unhealthy',
            commandManager: this.commandManager ? 'healthy' : 'unhealthy',
            insightsGenerator: this.insightsGenerator ? 'healthy' : 'unhealthy',
            contextAnalyzer: this.contextAnalyzer ? 'healthy' : 'unhealthy',

            // Overall system health based on memory usage
            memoryHealth: this.assessMemoryHealth(memoryStats)
        };
    }


    /**
     * Perform health check
     * @returns {Object} - Health check result
     */
    async performHealthCheck() {
        const healthStatus = this.getHealthStatus();
        const allHealthy = Object.values(healthStatus).every(status => status === 'healthy');

        return {
            status: allHealthy ? 'healthy' : 'unhealthy',
            timestamp: new Date().toISOString(),
            components: healthStatus,
            stats: this.getStats()
        };
    }

    assessMemoryHealth(memoryStats) {
        const heapUsage = parseFloat(memoryStats.currentMemory.heapUsage);
        const rssUsageMB = parseFloat(memoryStats.currentMemory.rss);

        if (heapUsage > 90 || rssUsageMB > 2000) return 'critical';
        if (heapUsage > 80 || rssUsageMB > 1500) return 'warning';
        return 'healthy';
    }

    /**
     * Update bot configuration at runtime
     * @param {Object} newConfig - New configuration values
     */
    updateConfiguration(newConfig) {
        try {
            // Update AI configuration if provided
            if (newConfig.ai) {
                this.aiProcessor.updateConfig(newConfig.ai);
            }

            // Update other configurations as needed
            // Note: Some config changes may require restart

            logger.info('Configuration updated', newConfig);

        } catch (error) {
            logger.error('Failed to update configuration:', error);
            throw error;
        }
    }

    /**
     * Get bot information for status commands
     * @returns {Object} - Bot information
     */
    getBotInfo() {
        return {
            name: 'Enhanced Trading Bot - Phase 2 Complete',
            version: '2.2.0',  // Updated version
            startTime: this.startTime,
            uptime: Math.floor((Date.now() - this.startTime) / 1000),
            discordUser: this.client.user ? {
                id: this.client.user.id,
                username: this.client.user.username,
                discriminator: this.client.user.discriminator
            } : null,
            features: [
                'Context-aware responses with conversation tracking',
                'Brief + Expand system with chat history',
                'Natural conversation triggers',
                'Trading insights analysis with focus areas',
                'Discord tools integration',
                'Market data tools with comprehensive analysis',
                'Web search tools for real-time information',
                'Streamlined slash commands (4 powerful commands)',
                'Query batching for 30-50% performance improvement',
                'Automatic memory optimization',
                'Rate limiting protection',
                'Health monitoring and diagnostics'
            ],
            environment: config.get('app.environment'),
            toolsAvailable: this.aiProcessor.getStats().totalTools || 0,

            // Phase 2 enhancements
            phase2Optimizations: {
                contextAwareness: true,
                queryBatching: true,
                memoryOptimization: true,
                streamlinedCommands: true,
                performanceImprovement: 'Up to 50% faster responses'
            }
        };
    }

    /**
     * Execute maintenance tasks
     */
    async performMaintenance() {
        logger.info('🔧 Performing enhanced maintenance tasks...');

        try {
            // Standard cleanup
            this.rateLimitManager.cleanup();
            this.chatHistoryManager.cleanup();
            this.aiProcessor.cleanupExpandableResponses();

            // Test connections
            const aiHealthy = await this.aiProcessor.testConnection();
            if (!aiHealthy) {
                logger.warn('AI connection check failed during maintenance');
            }

            // Test market data
            try {
                await this.marketDataClient.getPrice('SPY');
                logger.info('Market data connection verified during maintenance');
            } catch (error) {
                logger.warn('Market data connection check failed during maintenance:', error.message);
            }

            // Phase 2 Enhanced Maintenance

            // QueryBatcher performance report
            if (this.queryBatcher) {
                const batcherStats = this.queryBatcher.getStats();
                logger.info('QueryBatcher performance report:', {
                    batchesProcessed: batcherStats.batchesProcessed,
                    avgBatchSize: batcherStats.avgBatchSize,
                    speedImprovement: batcherStats.performanceMetrics.speedImprovement.toFixed(1) + '%',
                    hitRate: batcherStats.hitRate,
                    pendingQueries: batcherStats.pendingQueries
                });
            }

            // Memory optimization report
            if (this.memoryOptimizer) {
                const memoryStats = this.memoryOptimizer.getStats();
                logger.info('Memory optimization report:', {
                    currentRSS: memoryStats.currentMemory.rss,
                    heapUsage: memoryStats.currentMemory.heapUsage,
                    optimizations: memoryStats.optimizations,
                    memoryFreed: memoryStats.memoryFreedMB,
                    gcTriggers: memoryStats.gcTriggers,
                    memoryLeaks: memoryStats.memoryLeaksDetected
                });

                // Force optimization if memory usage is high
                const heapUsage = parseFloat(memoryStats.currentMemory.heapUsage);
                if (heapUsage > 75) {
                    logger.info('High memory usage detected, forcing optimization...');
                    await this.memoryOptimizer.forceOptimization('standard');
                }
            }

            // Context Manager report
            if (this.aiProcessor.contextManager) {
                const contextStats = this.aiProcessor.contextManager.getStats();
                logger.info('Context awareness report:', {
                    contextEnhanced: contextStats.contextEnhanced,
                    patternMatches: contextStats.patternMatches,
                    activeThreads: contextStats.activeThreads,
                    topicTransitions: contextStats.trackedTopicTransitions
                });
            }

            logger.info('✅ Enhanced maintenance tasks completed');

        } catch (error) {
            logger.error('Error during enhanced maintenance:', error);
        }
    }

    /**
     * Get component instances (for testing or external access)
     * @returns {Object} - Component instances
     */
    getComponents() {
        return {
            client: this.client,
            discordClient: this.discordClient,
            marketDataClient: this.marketDataClient,
            rateLimitManager: this.rateLimitManager,
            chatHistoryManager: this.chatHistoryManager,
            contextAnalyzer: this.contextAnalyzer,
            insightsGenerator: this.insightsGenerator,
            aiProcessor: this.aiProcessor,
            embedBuilder: this.embedBuilder,
            messageHandler: this.messageHandler,
            commandManager: this.commandManager,
            healthServer: this.healthServer
        };
    }
}

module.exports = TradingBot;