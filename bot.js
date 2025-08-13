// bot.js - Main entry point for the Discord Trading Bot
const TradingBot = require('./src/TradingBot');
const config = require('./src/config');
const logger = require('./src/core/Logger');

/**
 * Main application class
 */
class TradingBotApplication {
    constructor() {
        this.bot = null;
        this.isShuttingDown = false;
    }

    /**
     * Initialize and start the application
     */
    async start() {
        try {
            logger.info('🚀 Starting Discord Trading Bot Application...');
            logger.info(`Environment: ${config.get('app.environment')}`);
            logger.info(`Log Level: ${config.get('app.logLevel')}`);

            // Display configuration summary (no secrets)
            this.logConfigurationSummary();

            // Create and start the bot
            this.bot = new TradingBot();
            await this.bot.start();

            logger.info('✅ Discord Trading Bot Application started successfully');

        } catch (error) {
            logger.error('❌ Failed to start application:', error);
            process.exit(1);
        }
    }

    /**
     * Stop the application gracefully
     */
    async stop() {
        if (this.isShuttingDown) {
            logger.warn('Shutdown already in progress...');
            return;
        }

        this.isShuttingDown = true;
        logger.info('🛑 Stopping Discord Trading Bot Application...');

        try {
            if (this.bot) {
                await this.bot.stop();
            }
            logger.info('✅ Discord Trading Bot Application stopped successfully');
        } catch (error) {
            logger.error('❌ Error during application shutdown:', error);
            process.exit(1);
        }
    }

    /**
     * Log configuration summary (without secrets)
     */
    logConfigurationSummary() {
        const summary = {
            discord: {
                prefix: config.getDiscordConfig().prefix,
                maxResponseLength: config.getDiscordConfig().maxResponseLength,
                allowedChannels: config.getDiscordConfig().allowedChannels.length,
                adminRoles: config.getDiscordConfig().adminRoles.length
            },
            ai: {
                modelName: config.getAIConfig().modelName,
                maxOutputTokens: config.getAIConfig().maxOutputTokens,
                temperature: config.getAIConfig().temperature
            },
            features: {
                maxHistoryPerChannel: config.getChatConfig().maxHistoryPerChannel,
                insightChance: config.getChatConfig().insightChance,
                expandableResponseTTL: config.getChatConfig().expandableResponseTTL
            },
            rateLimiting: {
                cooldownTime: config.getRateLimitConfig().cooldownTime,
                maxRequestsPerMinute: config.getRateLimitConfig().maxRequestsPerMinute
            },
            insights: {
                maxMessages: config.getInsightsConfig().maxMessages,
                minPermission: config.getInsightsConfig().minPermission
            },
            healthCheck: config.get('app.enableHealthCheck')
        };

        logger.info('📋 Configuration Summary:', summary);
    }
}

// Create application instance
const app = new TradingBotApplication();

// Handle process signals for graceful shutdown
process.on('SIGTERM', async () => {
    logger.info('SIGTERM received');
    await app.stop();
    process.exit(0);
});

process.on('SIGINT', async () => {
    logger.info('SIGINT received (Ctrl+C)');
    await app.stop();
    process.exit(0);
});

// Handle uncaught exceptions and unhandled rejections
process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', error);
    // Give some time for logs to flush
    setTimeout(() => {
        process.exit(1);
    }, 1000);
});

process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    // Don't exit on unhandled rejection in production, just log it
    if (config.isDevelopment()) {
        setTimeout(() => {
            process.exit(1);
        }, 1000);
    }
});

// Handle warnings
process.on('warning', (warning) => {
    logger.warn('Process Warning:', {
        name: warning.name,
        message: warning.message,
        stack: warning.stack
    });
});

// Log Node.js version and environment info on startup
logger.info('🔧 Environment Information:', {
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    pid: process.pid,
    cwd: process.cwd(),
    execPath: process.execPath
});

// Start the application
if (require.main === module) {
    app.start().catch((error) => {
        logger.error('Failed to start application:', error);
        process.exit(1);
    });
}

// Export for testing or external use
module.exports = { TradingBotApplication, app };