// PM2 Ecosystem Configuration for Production
// File: ecosystem.config.js

const constants = {
    TIME: {
        FIVE_SECONDS: 5000,
        THIRTY_SECONDS: 30000,
        ONE_MINUTE: 60000,
        TWO_MINUTES: 120000,
        FIVE_MINUTES: 300000,
        TEN_MINUTES: 600000,
        THIRTY_MINUTES: 1800000,
        ONE_HOUR: 3600000,
        TWO_HOURS: 7200000,
        ONE_DAY: 86400000,
    }
};

module.exports = {
    apps: [{
        name: 'discord-trading-bot',
        script: 'bot.js',

        // Production settings
        instances: 1, // Discord bots should only run 1 instance
        exec_mode: 'fork', // Not cluster mode for Discord bots

        // Auto-restart configuration
        autorestart: true,
        watch: false, // Set to true for development
        max_memory_restart: '1G',
        restart_delay: 4000,
        max_restarts: 10,
        min_uptime: '10s',

        // Environment variables
        env: {
            NODE_ENV: 'development'
        },
        env_production: {
            NODE_ENV: 'production'
        },
        env_staging: {
            NODE_ENV: 'staging',
            LOG_LEVEL: 'debug'
        },

        // Logging
        log_file: './logs/combined.log',
        out_file: './logs/out.log',
        error_file: './logs/error.log',
        log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
        merge_logs: true,

        // Advanced settings
        kill_timeout: constants.TIME.FIVE_SECONDS,
        listen_timeout: constants.TIME.THIRTY_SECONDS,
        shutdown_with_message: true,

        // Health monitoring
        health_check_grace_period: 3000,

        // Process management
        pid_file: './pids/discord-bot.pid',

        // Source control
        ignore_watch: [
            'node_modules',
            'logs',
            'pids',
            '.git',
            '.env*',
            'README.md'
        ],

        // Environment variables
        env_file: '.env',

        // Performance
        node_args: '--max-old-space-size=1024',

        // Monitoring
        pmx: true,

        // Auto restart on file changes (dev only)
        watch: process.env.NODE_ENV === 'development' ? ['src/', 'services/'] : false,
    }],

    deploy: {
        production: {
            user: 'node',
            host: 'localhost',
            ref: 'origin/main',
            repo: 'git@github.com:wjb-dev/discord-trade-fast.git',
            path: '/var/www/discord-trading-bot',
            'pre-deploy-local': '',
            'post-deploy': 'npm install && pm2 reload ecosystem.config.js --env production',
            'pre-setup': '',
            'ssh_options': 'StrictHostKeyChecking=no'
        },
        staging: {
            user: 'deploy',
            host: 'staging-server.com',
            ref: 'origin/develop',
            repo: 'git@github.com:wjb-dev/discord-trade-fast.git',
            path: '/var/www/discord-trading-bot-staging',
            'post-deploy': 'npm install && pm2 reload ecosystem.config.js --env staging'
        }
    }
};