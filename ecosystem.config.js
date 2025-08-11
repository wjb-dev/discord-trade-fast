// PM2 Ecosystem Configuration for Production
// File: ecosystem.config.js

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
            NODE_ENV: 'development',
            LOG_LEVEL: 'debug'
        },
        env_production: {
            NODE_ENV: 'production',
            LOG_LEVEL: 'info'
        },
        env_staging: {
            NODE_ENV: 'staging',
            LOG_LEVEL: 'debug'
        },

        // Logging
        log_file: './logs/pm2-combined.log',
        out_file: './logs/pm2-out.log',
        error_file: './logs/pm2-error.log',
        log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
        merge_logs: true,

        // Advanced settings
        kill_timeout: 5000,
        listen_timeout: 3000,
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
        ]
    }],

    deploy: {
        production: {
            user: 'deploy',
            host: 'your-server.com',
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