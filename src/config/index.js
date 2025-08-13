// src/config/index.js
const path = require('path');
require('dotenv').config();

class ConfigManager {
    constructor() {
        this.config = this.loadConfig();
        this.validateConfig();
    }

    loadConfig() {
        return {
            // Discord Configuration
            discord: {
                token: process.env.DISCORD_TOKEN,
                clientId: process.env.CLIENT_ID,
                guildId: process.env.GUILD_ID,
                prefix: process.env.BOT_PREFIX || '!',
                allowedChannels: this.parseArray(process.env.ALLOWED_CHANNELS),
                adminRoles: this.parseArray(process.env.ADMIN_ROLES),
                maxResponseLength: 2000
            },

            // AI Configuration
            ai: {
                apiKey: process.env.GOOGLE_API_KEY,
                modelName: "gemini-2.0-flash",
                maxOutputTokens: 2048,
                temperature: 0.7,
                maxRetries: 3,
                timeout: 30000
            },
            deepseek: {
                apiKey: process.env.DEEPSEEK_API_KEY,
                modelName: "",
                maxTokens: 2048,
                temperature: 0.7,
                configuration: {
                    baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com/v1"
                },
                timeout: 30000,
            },

            // Rate Limiting
            rateLimiting: {
                cooldownTime: 3000, // 3 seconds
                maxRequestsPerMinute: 10
            },

            // Chat Features
            chat: {
                maxHistoryPerChannel: 50,
                expandableResponseTTL: 300000, // 5 minutes
                insightChance: 0.05, // 5% chance for periodic insights
                contextLookback: 10 // Messages to analyze for context
            },

            // Insights Feature
            insights: {
                roles: this.parseArray(process.env.INSIGHTS_ROLES || process.env.ADMIN_ROLES),
                maxMessages: parseInt(process.env.MAX_INSIGHTS_MESSAGES) || 200,
                minPermission: process.env.INSIGHTS_MIN_PERMISSION || 'ManageMessages'
            },

            // Services (Future microservices)
            services: {
                marketData: process.env.MARKET_DATA_SERVICE_URL,
                sentiment: process.env.SENTIMENT_SERVICE_URL,
                prediction: process.env.PREDICTION_SERVICE_URL,
                news: process.env.NEWS_SERVICE_URL,
                technicalAnalysis: process.env.TECHNICAL_ANALYSIS_SERVICE_URL,
                riskAssessment: process.env.RISK_ASSESSMENT_SERVICE_URL
            },

            // Application Settings
            app: {
                environment: process.env.NODE_ENV || 'development',
                logLevel: process.env.LOG_LEVEL || 'info',
                enableHealthCheck: process.env.ENABLE_HEALTH_CHECK === 'true',
                healthCheckPort: process.env.HEALTH_CHECK_PORT || 3000
            }
        };
    }

    validateConfig() {
        const required = [
            'discord.token',
            'discord.clientId',
            'ai.apiKey'
        ];

        for (const path of required) {
            const value = this.getNestedValue(this.config, path);
            if (!value) {
                throw new Error(`Missing required configuration: ${path}`);
            }
        }

        // Validate numeric values
        if (this.config.chat.maxHistoryPerChannel < 1) {
            throw new Error('maxHistoryPerChannel must be greater than 0');
        }

        if (this.config.insights.maxMessages < 1 || this.config.insights.maxMessages > 1000) {
            throw new Error('maxMessages must be between 1 and 1000');
        }
    }

    parseArray(str) {
        if (!str) return [];
        return str.split(',').map(s => s.trim()).filter(Boolean);
    }

    getNestedValue(obj, path) {
        return path.split('.').reduce((current, key) => current && current[key], obj);
    }

    get(path) {
        return this.getNestedValue(this.config, path) || this.config;
    }

    isDevelopment() {
        return this.config.app.environment === 'development';
    }

    isProduction() {
        return this.config.app.environment === 'production';
    }

    // Helper methods for common configs
    getDiscordConfig() {
        return this.config.discord;
    }

    getAIConfig() {
        return this.config.ai;
    }

    getChatConfig() {
        return this.config.chat;
    }

    getInsightsConfig() {
        return this.config.insights;
    }

    getRateLimitConfig() {
        return this.config.rateLimiting;
    }

    getServicesConfig() {
        return this.config.services;
    }
}

module.exports = new ConfigManager();