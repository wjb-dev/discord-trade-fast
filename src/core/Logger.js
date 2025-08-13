// src/core/Logger.js
const winston = require('winston');
const fs = require('fs');
const config = require('../config');

class Logger {
    constructor() {
        this.ensureLogsDirectory();
        this.logger = this.createLogger();
    }

    ensureLogsDirectory() {
        if (!fs.existsSync('logs')) {
            fs.mkdirSync('logs');
        }
    }

    createLogger() {
        const logFormat = winston.format.combine(
            winston.format.timestamp(),
            winston.format.errors({ stack: true }),
            winston.format.json()
        );

        const consoleFormat = winston.format.combine(
            winston.format.colorize(),
            winston.format.simple()
        );

        return winston.createLogger({
            level: config.get('app.logLevel'),
            format: logFormat,
            defaultMeta: {
                service: 'discord-trading-bot',
                environment: config.get('app.environment')
            },
            transports: [
                new winston.transports.File({
                    filename: 'logs/error.log',
                    level: 'error'
                }),
                new winston.transports.File({
                    filename: 'logs/combined.log'
                }),
                new winston.transports.Console({
                    format: consoleFormat
                })
            ]
        });
    }

    // Convenience methods
    info(message, meta = {}) {
        this.logger.info(message, meta);
    }

    error(message, meta = {}) {
        this.logger.error(message, meta);
    }

    warn(message, meta = {}) {
        this.logger.warn(message, meta);
    }

    debug(message, meta = {}) {
        this.logger.debug(message, meta);
    }

    // Specific logging methods for different types of events
    logQueryProcessed(data) {
        this.info('Query processed', {
            type: 'query_processed',
            user: data.user,
            queryLength: data.query?.length || 0,
            responseType: data.type,
            hasExpansion: data.hasExpansion,
            responseLength: data.responseLength || 0,
            latency: data.latency
        });
    }

    logCommandExecuted(data) {
        this.info('Command executed', {
            type: 'command_executed',
            command: data.command,
            user: data.user,
            channel: data.channel,
            guild: data.guild,
            options: data.options,
            success: data.success,
            latency: data.latency
        });
    }

    logInsightsGenerated(data) {
        this.info('Insights generated', {
            type: 'insights_generated',
            channel: data.channel,
            messagesAnalyzed: data.messagesAnalyzed,
            participants: data.participants,
            requestedBy: data.requestedBy,
            success: data.success
        });
    }

    logRateLimitHit(data) {
        this.warn('Rate limit hit', {
            type: 'rate_limit_hit',
            user: data.user,
            limitType: data.limitType,
            currentCount: data.currentCount,
            limit: data.limit
        });
    }

    logError(error, context = {}) {
        this.error('Application error', {
            type: 'application_error',
            error: error.message,
            stack: error.stack,
            context
        });
    }

    // Bot statistics logging
    logBotStats(stats) {
        this.info('Bot statistics', {
            type: 'bot_stats',
            ...stats
        });
    }

    // Health check logging
    logHealthCheck(status) {
        this.info('Health check', {
            type: 'health_check',
            status: status.status,
            timestamp: status.timestamp,
            stats: status.stats
        });
    }
}

module.exports = new Logger();