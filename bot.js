// bot.js - Main entry point for the Discord Trading Bot
const TradingBot = require('./src/TradingBot');
const config = require('./src/config');
const logger = require('./src/core/Logger');
const constants = require('./src/config/constants');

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
            // Validate environment variables early
            this.validateEnvironmentVariables();

            // Display configuration summary (no secrets)
            this.logConfigurationSummary();

            // Create and start the bot
            this.bot = new TradingBot();
            await this.bot.start();
            logger.info('✅ TradingBot started successfully');

        } catch (error) {
            logger.error('💥 Failed to start application', {
                error: error.message,
                stack: error.stack
            });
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
     * Validate required environment variables
     */
    validateEnvironmentVariables() {
        const requiredVars = [
            'DISCORD_TOKEN',
            'CLIENT_ID',
            'DEEPSEEK_API_KEY'
        ];
        
        const missingVars = [];
        
        requiredVars.forEach(varName => {
            if (!process.env[varName]) {
                missingVars.push(varName);
            }
        });
        
        if (missingVars.length > 0) {
            const errorMsg = `Missing required environment variables: ${missingVars.join(', ')}. Please create a .env file with these variables.`;
            throw new Error(errorMsg);
        }
    }

    /**
     * Log configuration summary (without secrets)
     */
    logConfigurationSummary() {
        // Configuration summary logging removed for cleaner startup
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
    }, constants.TIME.ONE_SECOND);
});

process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    // Don't exit on unhandled rejection in production, just log it
    if (config.isDevelopment()) {
        setTimeout(() => {
            process.exit(1);
        }, constants.TIME.ONE_SECOND);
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

// Environment information logging removed for cleaner startup

// Start the application
if (require.main === module) {
    app.start().catch((error) => {
        logger.error('Failed to start application:', error);
        process.exit(1);
    });
}

// Export for testing or external use
module.exports = { TradingBotApplication, app };