// src/discord/DiscordClient.js
const { Client, GatewayIntentBits, Events, ActivityType } = require('discord.js');
const config = require('../config');
const constants = require('../config/constants');
const logger = require('../core/Logger');

class DiscordClient {
    constructor() {
        this.client = null;
        this.isReady = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = constants.DISCORD.RECONNECT_DELAY;

        this.discordConfig = config.getDiscordConfig();

        // Event handlers storage
        this.eventHandlers = new Map();

        this.initialize();
    }

    /**
     * Initialize Discord client with proper configuration
     */
    initialize() {
        this.client = new Client({
            intents: this.getRequiredIntents(),
            presence: this.getPresenceConfig(),
            failIfNotExists: false,
            allowedMentions: {
                parse: ['users'],
                repliedUser: false
            },
            rest: {
                timeout: constants.SERVICE_TIMEOUTS.AI_MODEL,
                retries: 3
            },
            ws: {
                properties: {
                    browser: 'discord-trading-bot'
                }
            }
        });

        this.setupDefaultEventHandlers();
        logger.info('Discord client initialized');
    }

    /**
     * Get required Discord intents
     * @returns {Array} - Array of required intents
     */
    getRequiredIntents() {
        return [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildMessages,
            GatewayIntentBits.MessageContent,
            GatewayIntentBits.GuildMessageReactions,
            GatewayIntentBits.DirectMessages
        ];
    }

    /**
     * Get presence configuration for the bot
     * @returns {Object} - Presence configuration
     */
    getPresenceConfig() {
        const environment = config.get('app.environment');

        const activities = {
            development: {
                name: 'markets [DEV] 📊',
                type: ActivityType.Watching
            },
            production: {
                name: 'the markets 📈',
                type: ActivityType.Watching
            }
        };

        return {
            status: 'online',
            activities: [activities[environment] || activities.production]
        };
    }

    /**
     * Setup default event handlers for client lifecycle
     */
    setupDefaultEventHandlers() {
        // Client ready event
        this.client.once(Events.ClientReady, (readyClient) => {
            this.onClientReady(readyClient);
        });

        // Error handling
        this.client.on(Events.Error, (error) => {
            this.onError(error);
        });

        this.client.on(Events.Warn, (warning) => {
            this.onWarning(warning);
        });

        // Connection events
        this.client.on(Events.ShardReady, (id) => {
            logger.info(`Shard ${id} ready`);
        });

        this.client.on(Events.ShardDisconnect, (event, id) => {
            logger.warn(`Shard ${id} disconnected`, { event });
        });

        this.client.on(Events.ShardReconnecting, (id) => {
            logger.info(`Shard ${id} reconnecting`);
        });

        // Rate limit handling
        this.client.rest.on('rateLimited', (rateLimitInfo) => {
            logger.warn('Discord API rate limited', {
                timeout: rateLimitInfo.timeout,
                limit: rateLimitInfo.limit,
                method: rateLimitInfo.method,
                path: rateLimitInfo.path,
                route: rateLimitInfo.route
            });
        });

        // Debug events in development
        if (config.isDevelopment()) {
            this.client.on(Events.Debug, (info) => {
                if (info.includes('heartbeat')) return; // Skip heartbeat spam
                logger.debug('Discord Debug:', info);
            });
        }
    }

    /**
     * Handle client ready event
     * @param {Object} readyClient - Ready Discord client
     */
    onClientReady(readyClient) {
        this.isReady = true;
        this.reconnectAttempts = 0;

        logger.info(`🚀 Discord client ready as ${readyClient.user.tag}`, {
            userId: readyClient.user.id,
            guilds: this.client.guilds.cache.size,
            users: this.client.users.cache.size,
            channels: this.client.channels.cache.size
        });

        // Update presence periodically
        this.startPresenceRotation();

        // Emit custom ready event for other components
        this.emit('botReady', readyClient);
    }

    /**
     * Handle client errors
     * @param {Error} error - Discord client error
     */
    onError(error) {
        logger.error('Discord client error:', error);

        // Handle specific error types
        if (error.code === 'TOKEN_INVALID') {
            logger.error('Invalid Discord token provided');
            process.exit(1);
        }

        if (error.code === 'DISALLOWED_INTENTS') {
            logger.error('Bot is missing required privileged intents');
            process.exit(1);
        }

        // Attempt reconnection for network errors
        if (error.code === 'ENOTFOUND' || error.code === 'ECONNRESET') {
            this.attemptReconnection();
        }
    }

    /**
     * Handle client warnings
     * @param {string} warning - Warning message
     */
    onWarning(warning) {
        logger.warn('Discord client warning:', warning);
    }

    /**
     * Start the Discord client
     * @returns {Promise} - Login promise
     */
        async start() {
        const startTime = Date.now();
        
        try {
            // Debug logging to understand config structure
            logger.info('🔍 Discord config debug info', {
                hasDiscordConfig: !!this.discordConfig,
                configKeys: this.discordConfig ? Object.keys(this.discordConfig) : 'no config',
                hasToken: !!this.discordConfig?.token,
                hasClientId: !!this.discordConfig?.clientId,
                timestamp: new Date().toISOString()
            });
            
            // Log environment variable status
            logger.info('🔍 Environment variables status', {
                DISCORD_TOKEN: !!process.env.DISCORD_TOKEN ? '✅ Set' : '❌ Missing',
                CLIENT_ID: !!process.env.CLIENT_ID ? '✅ Set' : '❌ Missing',
                GUILD_ID: !!process.env.GUILD_ID ? '✅ Set' : '❌ Missing',
                NODE_ENV: process.env.NODE_ENV || 'development',
                timestamp: new Date().toISOString()
            });
            
            logger.info('🤖 Starting Discord client...', {
                clientId: this.discordConfig?.clientId || 'not set',
                intents: this.getRequiredIntents().map(intent => intent.toString()),
                timestamp: new Date().toISOString()
            });

            if (!this.discordConfig?.token) {
                logger.error('❌ Discord token missing from environment', {
                    hasDiscordToken: !!process.env.DISCORD_TOKEN,
                    hasClientId: !!process.env.CLIENT_ID,
                    environment: process.env.NODE_ENV || 'development',
                    timestamp: new Date().toISOString()
                });
                throw new Error('Discord token is required (DISCORD_TOKEN environment variable)');
            }
            
            if (!this.discordConfig?.clientId) {
                logger.error('❌ Discord client ID missing from environment', {
                    hasDiscordToken: !!process.env.DISCORD_TOKEN,
                    hasClientId: !!process.env.CLIENT_ID,
                    environment: process.env.NODE_ENV || 'development',
                    timestamp: new Date().toISOString()
                });
                throw new Error('Discord client ID is required (CLIENT_ID environment variable)');
            }

            logger.info('🔐 Logging into Discord...');
            await this.client.login(this.discordConfig.token);
            logger.info('✅ Discord client login successful');
            
            const startupTime = Date.now() - startTime;
            logger.info('🎉 Discord client started successfully', {
                startupTime: `${startupTime}ms`,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            const startupTime = Date.now() - startTime;
            logger.error('💥 Failed to start Discord client', {
                error: error.message,
                stack: error.stack,
                startupTime: `${startupTime}ms`,
                timestamp: new Date().toISOString()
            });
            throw error;
        }
    }

    /**
     * Stop the Discord client
     * @returns {Promise} - Destroy promise
     */
    async stop() {
        try {
            logger.info('Stopping Discord client...');

            this.isReady = false;

            if (this.presenceInterval) {
                clearInterval(this.presenceInterval);
            }

            if (this.client) {
                this.client.destroy();
            }

            logger.info('Discord client stopped');

        } catch (error) {
            logger.error('Error stopping Discord client:', error);
            throw error;
        }
    }

    /**
     * Attempt reconnection with exponential backoff
     */
    async attemptReconnection() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            logger.error('Max reconnection attempts reached, giving up');
            process.exit(1);
        }

        this.reconnectAttempts++;
        const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

        logger.warn(`Attempting reconnection ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms`);

        setTimeout(async () => {
            try {
                await this.start();
            } catch (error) {
                logger.error(`Reconnection attempt ${this.reconnectAttempts} failed:`, error);
                this.attemptReconnection();
            }
        }, delay);
    }

    /**
     * Start presence rotation (changes bot status periodically)
     */
    startPresenceRotation() {
        const activities = [
            { name: 'the markets 📈', type: ActivityType.Watching },
            { name: 'trading signals 📊', type: ActivityType.Listening },
            { name: 'market analysis 🔍', type: ActivityType.Playing },
            { name: 'your portfolios 💼', type: ActivityType.Watching }
        ];

        let currentIndex = 0;

        this.presenceInterval = setInterval(() => {
            if (this.isReady && this.client.user) {
                this.client.user.setActivity(activities[currentIndex]);
                currentIndex = (currentIndex + 1) % activities.length;
            }
        }, constants.DISCORD.PRESENCE_UPDATE_INTERVAL); // Change every 5 minutes
    }

    /**
     * Register event handler
     * @param {string} eventName - Discord event name
     * @param {Function} handler - Event handler function
     */
    on(eventName, handler) {
        if (!this.eventHandlers.has(eventName)) {
            this.eventHandlers.set(eventName, []);
        }

        this.eventHandlers.get(eventName).push(handler);
        this.client.on(eventName, handler);

        logger.debug(`Registered handler for event: ${eventName}`);
    }

    /**
     * Register one-time event handler
     * @param {string} eventName - Discord event name
     * @param {Function} handler - Event handler function
     */
    once(eventName, handler) {
        this.client.once(eventName, handler);
        logger.debug(`Registered one-time handler for event: ${eventName}`);
    }

    /**
     * Remove event handler
     * @param {string} eventName - Discord event name
     * @param {Function} handler - Event handler function
     */
    off(eventName, handler) {
        const handlers = this.eventHandlers.get(eventName);
        if (handlers) {
            const index = handlers.indexOf(handler);
            if (index > -1) {
                handlers.splice(index, 1);
                this.client.off(eventName, handler);
                logger.debug(`Removed handler for event: ${eventName}`);
            }
        }
    }

    /**
     * Emit custom event to registered handlers
     * @param {string} eventName - Event name
     * @param {...any} args - Event arguments
     */
    emit(eventName, ...args) {
        const handlers = this.eventHandlers.get(eventName);
        if (handlers) {
            handlers.forEach(handler => {
                try {
                    handler(...args);
                } catch (error) {
                    logger.error(`Error in event handler for ${eventName}:`, error);
                }
            });
        }
    }

    /**
     * Get client statistics
     * @returns {Object} - Client statistics
     */
    getStats() {
        if (!this.client || !this.isReady) {
            return {
                ready: false,
                guilds: 0,
                users: 0,
                channels: 0
            };
        }

        return {
            ready: this.isReady,
            guilds: this.client.guilds.cache.size,
            users: this.client.users.cache.size,
            channels: this.client.channels.cache.size,
            ping: this.client.ws.ping,
            uptime: this.client.uptime,
            reconnectAttempts: this.reconnectAttempts
        };
    }

    /**
     * Get health status
     * @returns {Object} - Health status
     */
    getHealthStatus() {
        return {
            connected: this.isReady,
            ping: this.client?.ws?.ping || null,
            guilds: this.client?.guilds?.cache?.size || 0,
            lastHeartbeat: this.client?.ws?.lastHeartbeatAcked || null,
            status: this.client?.ws?.status || 'disconnected'
        };
    }

    /**
     * Update bot presence
     * @param {Object} presence - Presence configuration
     */
    async updatePresence(presence) {
        if (this.isReady && this.client.user) {
            try {
                await this.client.user.setPresence(presence);
                logger.debug('Bot presence updated', presence);
            } catch (error) {
                logger.error('Failed to update presence:', error);
            }
        }
    }

    /**
     * Set bot status
     * @param {string} status - Bot status (online, idle, dnd, invisible)
     */
    async setStatus(status) {
        await this.updatePresence({ status });
    }

    /**
     * Set bot activity
     * @param {string} name - Activity name
     * @param {ActivityType} type - Activity type
     */
    async setActivity(name, type = ActivityType.Playing) {
        await this.updatePresence({
            activities: [{ name, type }]
        });
    }

    /**
     * Get the underlying Discord.js client
     * @returns {Client} - Discord.js client instance
     */
    getClient() {
        return this.client;
    }

    /**
     * Check if client is ready
     * @returns {boolean} - True if ready
     */
    isClientReady() {
        return this.isReady;
    }

    /**
     * Get user by ID
     * @param {string} userId - User ID
     * @returns {User|null} - User object or null
     */
    async getUser(userId) {
        try {
            return await this.client.users.fetch(userId);
        } catch (error) {
            logger.warn(`Failed to fetch user ${userId}:`, error);
            return null;
        }
    }

    /**
     * Get guild by ID
     * @param {string} guildId - Guild ID
     * @returns {Guild|null} - Guild object or null
     */
    getGuild(guildId) {
        return this.client.guilds.cache.get(guildId) || null;
    }

    /**
     * Get channel by ID
     * @param {string} channelId - Channel ID
     * @returns {Channel|null} - Channel object or null
     */
    getChannel(channelId) {
        return this.client.channels.cache.get(channelId) || null;
    }

    /**
     * Check if bot has permission in guild
     * @param {string} guildId - Guild ID
     * @param {string} permission - Permission name
     * @returns {boolean} - True if has permission
     */
    hasPermission(guildId, permission) {
        const guild = this.getGuild(guildId);
        if (!guild) return false;

        const botMember = guild.members.cache.get(this.client.user.id);
        return botMember ? botMember.permissions.has(permission) : false;
    }
}

module.exports = DiscordClient;