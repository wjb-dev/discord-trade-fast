// src/core/HealthServer.js
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const constants = require('../config/constants');
const config = require('../config');
const logger = require('./Logger');

class HealthServer {
    constructor(tradingBot) {
        this.tradingBot = tradingBot;
        this.app = express();
        this.server = null;
        this.port = config.get('app.healthCheckPort');

        this.setupMiddleware();
        this.setupRoutes();
    }

    /**
     * Setup Express middleware
     */
    setupMiddleware() {
        // Security middleware
        this.app.use(helmet({
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    styleSrc: ["'self'", "'unsafe-inline'"],
                    scriptSrc: ["'self'"],
                    imgSrc: ["'self'", "data:", "https:"],
                }
            }
        }));

        // Compression middleware
        this.app.use(compression());

        // Rate limiting for health endpoints
        const healthLimiter = rateLimit({
            windowMs: constants.TIME.ONE_MINUTE, // 1 minute
            max: 100, // limit each IP to 100 requests per windowMs
            message: 'Too many health check requests from this IP, please try again later.',
            standardHeaders: true,
            legacyHeaders: false,
        });

        this.app.use(healthLimiter);

        // JSON parsing
        this.app.use(express.json({ limit: '1mb' }));

        // Request logging middleware
        this.app.use((req, res, next) => {
            logger.debug('Health server request', {
                method: req.method,
                url: req.url,
                ip: req.ip,
                userAgent: req.get('User-Agent')
            });
            next();
        });
    }

    /**
     * Setup health check routes
     */
    setupRoutes() {
        // Root health check - basic liveness probe
        this.app.get('/', (req, res) => {
            res.json({
                status: 'ok',
                message: 'Trading Bot Health Server is running',
                timestamp: new Date().toISOString()
            });
        });

        // Liveness probe - indicates if the application is running
        this.app.get('/health/live', (req, res) => {
            res.json({
                status: 'alive',
                timestamp: new Date().toISOString(),
                uptime: process.uptime()
            });
        });

        // Readiness probe - indicates if the application is ready to serve traffic
        this.app.get('/health/ready', async (req, res) => {
            try {
                const healthCheck = await this.tradingBot.performHealthCheck();

                if (healthCheck.status === 'healthy') {
                    res.json({
                        status: 'ready',
                        timestamp: healthCheck.timestamp,
                        components: healthCheck.components
                    });
                } else {
                    res.status(503).json({
                        status: 'not ready',
                        timestamp: healthCheck.timestamp,
                        components: healthCheck.components,
                        issues: this.getHealthIssues(healthCheck.components)
                    });
                }
            } catch (error) {
                logger.error('Readiness check failed:', error);
                res.status(503).json({
                    status: 'error',
                    timestamp: new Date().toISOString(),
                    error: error.message
                });
            }
        });

        // Detailed health check with full statistics
        this.app.get('/health', async (req, res) => {
            try {
                const healthCheck = await this.tradingBot.performHealthCheck();

                const response = {
                    ...healthCheck,
                    botInfo: this.tradingBot.getBotInfo(),
                    environment: config.get('app.environment'),
                    nodeVersion: process.version,
                    memoryUsage: process.memoryUsage(),
                    cpuUsage: process.cpuUsage()
                };

                logger.logHealthCheck(response);

                if (healthCheck.status === 'healthy') {
                    res.json(response);
                } else {
                    res.status(503).json({
                        ...response,
                        issues: this.getHealthIssues(healthCheck.components)
                    });
                }
            } catch (error) {
                logger.error('Health check failed:', error);
                res.status(500).json({
                    status: 'error',
                    timestamp: new Date().toISOString(),
                    error: error.message
                });
            }
        });

        // Bot statistics endpoint
        this.app.get('/stats', (req, res) => {
            try {
                const stats = this.tradingBot.getStats();
                res.json({
                    timestamp: new Date().toISOString(),
                    ...stats
                });
            } catch (error) {
                logger.error('Stats endpoint error:', error);
                res.status(500).json({
                    error: 'Failed to retrieve statistics',
                    timestamp: new Date().toISOString()
                });
            }
        });

        // Bot information endpoint
        this.app.get('/info', (req, res) => {
            try {
                const botInfo = this.tradingBot.getBotInfo();
                res.json({
                    timestamp: new Date().toISOString(),
                    ...botInfo
                });
            } catch (error) {
                logger.error('Info endpoint error:', error);
                res.status(500).json({
                    error: 'Failed to retrieve bot information',
                    timestamp: new Date().toISOString()
                });
            }
        });

        // Maintenance endpoint (trigger maintenance tasks)
        this.app.post('/maintenance', async (req, res) => {
            try {
                await this.tradingBot.performMaintenance();
                res.json({
                    status: 'maintenance completed',
                    timestamp: new Date().toISOString()
                });
            } catch (error) {
                logger.error('Maintenance endpoint error:', error);
                res.status(500).json({
                    error: 'Maintenance failed',
                    details: error.message,
                    timestamp: new Date().toISOString()
                });
            }
        });

        // Configuration endpoint (read-only)
        this.app.get('/config', (req, res) => {
            try {
                // Return safe configuration (no secrets)
                const safeConfig = {
                    environment: config.get('app.environment'),
                    features: {
                        healthCheck: config.get('app.enableHealthCheck'),
                        maxHistoryPerChannel: config.getChatConfig().maxHistoryPerChannel,
                        maxRequestsPerMinute: config.getRateLimitConfig().maxRequestsPerMinute,
                        cooldownTime: config.getRateLimitConfig().cooldownTime
                    },
                    limits: {
                        maxResponseLength: config.getDiscordConfig().maxResponseLength,
                        maxInsightsMessages: config.getInsightsConfig().maxMessages,
                        expandableResponseTTL: config.getChatConfig().expandableResponseTTL
                    }
                };

                res.json({
                    timestamp: new Date().toISOString(),
                    config: safeConfig
                });
            } catch (error) {
                logger.error('Config endpoint error:', error);
                res.status(500).json({
                    error: 'Failed to retrieve configuration',
                    timestamp: new Date().toISOString()
                });
            }
        });

        // Metrics endpoint (Prometheus-style)
        this.app.get('/metrics', (req, res) => {
            try {
                const stats = this.tradingBot.getStats();
                const metrics = this.formatMetricsForPrometheus(stats);

                res.set('Content-Type', 'text/plain');
                res.send(metrics);
            } catch (error) {
                logger.error('Metrics endpoint error:', error);
                res.status(500).send('# Error retrieving metrics\n');
            }
        });

        // 404 handler
        this.app.use('*', (req, res) => {
            res.status(404).json({
                error: 'Endpoint not found',
                timestamp: new Date().toISOString(),
                availableEndpoints: [
                    'GET /',
                    'GET /health/live',
                    'GET /health/ready',
                    'GET /health',
                    'GET /stats',
                    'GET /info',
                    'GET /config',
                    'GET /metrics',
                    'POST /maintenance'
                ]
            });
        });

        // Error handler
        this.app.use((error, req, res, next) => {
            logger.error('Health server error:', error);
            res.status(500).json({
                error: 'Internal server error',
                timestamp: new Date().toISOString()
            });
        });
    }

    /**
     * Start the health server
     * @returns {Promise} - Server start promise
     */
    async start() {
        const startTime = Date.now();
        
        return new Promise((resolve, reject) => {
            try {
                logger.info('🏥 Starting health check server...', {
                    port: this.port,
                    environment: process.env.NODE_ENV || 'development',
                    timestamp: new Date().toISOString()
                });
                
                this.server = this.app.listen(this.port, () => {
                    const startupTime = Date.now() - startTime;
                    logger.info('✅ Health check server started successfully', {
                        port: this.port,
                        startupTime: `${startupTime}ms`,
                        timestamp: new Date().toISOString()
                    });
                    
                    logger.info('🔗 Health endpoints available at:', {
                        health: `http://localhost:${this.port}/health`,
                        live: `http://localhost:${this.port}/health/live`,
                        ready: `http://localhost:${this.port}/health/ready`,
                        stats: `http://localhost:${this.port}/stats`
                    });
                    
                    resolve();
                });

                this.server.on('error', (error) => {
                    logger.error('💥 Health server error', {
                        error: error.message,
                        code: error.code,
                        timestamp: new Date().toISOString()
                    });
                    reject(error);
                });

            } catch (error) {
                const startupTime = Date.now() - startTime;
                logger.error('💥 Failed to start health server', {
                    error: error.message,
                    stack: error.stack,
                    startupTime: `${startupTime}ms`,
                    port: this.port,
                    timestamp: new Date().toISOString()
                });
                reject(error);
            }
        });
    }

    /**
     * Stop the health server
     * @returns {Promise} - Server stop promise
     */
    async stop() {
        return new Promise((resolve) => {
            if (this.server) {
                this.server.close(() => {
                    logger.info('Health check server stopped');
                    resolve();
                });
            } else {
                resolve();
            }
        });
    }

    /**
     * Get health issues from component status
     * @param {Object} components - Component health status
     * @returns {Array} - Array of health issues
     */
    getHealthIssues(components) {
        const issues = [];

        Object.entries(components).forEach(([component, status]) => {
            if (status !== 'healthy') {
                issues.push({
                    component,
                    status,
                    severity: this.getIssueSeverity(component, status)
                });
            }
        });

        return issues;
    }

    /**
     * Get severity level for health issue
     * @param {string} component - Component name
     * @param {string} status - Component status
     * @returns {string} - Severity level
     */
    getIssueSeverity(component, status) {
        const criticalComponents = ['discord', 'ai'];

        if (criticalComponents.includes(component)) {
            return 'critical';
        }

        return 'warning';
    }

    /**
     * Format statistics for Prometheus metrics
     * @param {Object} stats - Bot statistics
     * @returns {string} - Prometheus metrics format
     */
    formatMetricsForPrometheus(stats) {
        const metrics = [];

        // Basic metrics
        metrics.push(`# HELP tradingbot_uptime_seconds Bot uptime in seconds`);
        metrics.push(`# TYPE tradingbot_uptime_seconds counter`);
        metrics.push(`tradingbot_uptime_seconds ${stats.uptime}`);

        metrics.push(`# HELP tradingbot_servers_total Number of Discord servers`);
        metrics.push(`# TYPE tradingbot_servers_total gauge`);
        metrics.push(`tradingbot_servers_total ${stats.servers}`);

        metrics.push(`# HELP tradingbot_users_total Number of Discord users`);
        metrics.push(`# TYPE tradingbot_users_total gauge`);
        metrics.push(`tradingbot_users_total ${stats.users}`);

        // Message handler metrics
        if (stats.messageHandler) {
            metrics.push(`# HELP tradingbot_messages_processed_total Total messages processed`);
            metrics.push(`# TYPE tradingbot_messages_processed_total counter`);
            metrics.push(`tradingbot_messages_processed_total ${stats.messageHandler.messagesProcessed || 0}`);

            metrics.push(`# HELP tradingbot_message_errors_total Total message processing errors`);
            metrics.push(`# TYPE tradingbot_message_errors_total counter`);
            metrics.push(`tradingbot_message_errors_total ${stats.messageHandler.errorsEncountered || 0}`);
        }

        // Command manager metrics
        if (stats.commandManager) {
            metrics.push(`# HELP tradingbot_commands_executed_total Total commands executed`);
            metrics.push(`# TYPE tradingbot_commands_executed_total counter`);
            metrics.push(`tradingbot_commands_executed_total ${stats.commandManager.commandsExecuted || 0}`);

            metrics.push(`# HELP tradingbot_commands_succeeded_total Total commands succeeded`);
            metrics.push(`# TYPE tradingbot_commands_succeeded_total counter`);
            metrics.push(`tradingbot_commands_succeeded_total ${stats.commandManager.commandsSucceeded || 0}`);
        }

        // Memory metrics
        if (stats.memory) {
            metrics.push(`# HELP tradingbot_memory_usage_bytes Memory usage in bytes`);
            metrics.push(`# TYPE tradingbot_memory_usage_bytes gauge`);
            metrics.push(`tradingbot_memory_usage_bytes{type="rss"} ${stats.memory.rss}`);
            metrics.push(`tradingbot_memory_usage_bytes{type="heapTotal"} ${stats.memory.heapTotal}`);
            metrics.push(`tradingbot_memory_usage_bytes{type="heapUsed"} ${stats.memory.heapUsed}`);
        }

        return metrics.join('\n') + '\n';
    }

    /**
     * Get health server statistics
     * @returns {Object} - Health server stats
     */
    getStats() {
        return {
            isRunning: this.server !== null,
            port: this.port,
            endpoints: [
                '/',
                '/health/live',
                '/health/ready',
                '/health',
                '/stats',
                '/info',
                '/config',
                '/metrics',
                '/maintenance'
            ]
        };
    }
}

module.exports = HealthServer;