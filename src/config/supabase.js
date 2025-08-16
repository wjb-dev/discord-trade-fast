// src/config/supabase.js
const logger = require('../core/Logger');

class SupabaseConfig {
    constructor() {
        this.validateEnvironment();
    }

    /**
     * Validate required environment variables
     */
    validateEnvironment() {
        const requiredVars = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];
        const missingVars = requiredVars.filter(varName => !process.env[varName]);

        if (missingVars.length > 0) {
            logger.warn('⚠️ Missing Supabase environment variables', {
                missing: missingVars,
                note: 'Supabase logging will be disabled'
            });
            return false;
        }

        logger.info('✅ Supabase environment variables validated', {
            hasUrl: !!process.env.SUPABASE_URL,
            hasAnonKey: !!process.env.SUPABASE_ANON_KEY,
            hasServiceKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY
        });

        return true;
    }

    /**
     * Get Supabase configuration
     */
    getConfig() {
        return {
            url: process.env.SUPABASE_URL,
            anonKey: process.env.SUPABASE_ANON_KEY,
            serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
            isEnabled: this.validateEnvironment()
        };
    }

    /**
     * Get logging configuration
     */
    getLoggingConfig() {
        return {
            enabled: process.env.ENABLE_SUPABASE_LOGGING === 'true',
            batchSize: parseInt(process.env.SUPABASE_BATCH_SIZE) || 10,
            batchTimeout: parseInt(process.env.SUPABASE_BATCH_TIMEOUT) || 5000,
            retentionDays: parseInt(process.env.SUPABASE_RETENTION_DAYS) || 30
        };
    }

    /**
     * Get database configuration
     */
    getDatabaseConfig() {
        return {
            schema: process.env.SUPABASE_SCHEMA || 'public',
            tableName: process.env.SUPABASE_TABLE_NAME || 'ai_processing_logs',
            enableRLS: process.env.SUPABASE_ENABLE_RLS !== 'false',
            enableRealtime: process.env.SUPABASE_ENABLE_REALTIME !== 'false'
        };
    }

    /**
     * Get performance configuration
     */
    getPerformanceConfig() {
        return {
            maxPoolSize: parseInt(process.env.SUPABASE_MAX_POOL_SIZE) || 10,
            connectionTimeout: parseInt(process.env.SUPABASE_CONNECTION_TIMEOUT) || 5000,
            queryTimeout: parseInt(process.env.SUPABASE_QUERY_TIMEOUT) || 30000,
            enablePartitioning: process.env.SUPABASE_ENABLE_PARTITIONING === 'true',
            enableMaterializedViews: process.env.SUPABASE_ENABLE_MATERIALIZED_VIEWS !== 'false'
        };
    }

    /**
     * Get monitoring configuration
     */
    getMonitoringConfig() {
        return {
            enableHealthChecks: process.env.SUPABASE_ENABLE_HEALTH_CHECKS !== 'false',
            healthCheckInterval: parseInt(process.env.SUPABASE_HEALTH_CHECK_INTERVAL) || 60000,
            enableMetrics: process.env.SUPABASE_ENABLE_METRICS !== 'false',
            enableLogging: process.env.SUPABASE_ENABLE_LOGGING !== 'false'
        };
    }

    /**
     * Get all configuration
     */
    getAllConfig() {
        return {
            ...this.getConfig(),
            logging: this.getLoggingConfig(),
            database: this.getDatabaseConfig(),
            performance: this.getPerformanceConfig(),
            monitoring: this.getMonitoringConfig()
        };
    }

    /**
     * Validate configuration
     */
    validateConfig() {
        const config = this.getAllConfig();
        const errors = [];

        if (!config.url) errors.push('SUPABASE_URL is required');
        if (!config.anonKey) errors.push('SUPABASE_ANON_KEY is required');
        if (config.logging.batchSize < 1) errors.push('SUPABASE_BATCH_SIZE must be >= 1');
        if (config.logging.batchTimeout < 100) errors.push('SUPABASE_BATCH_TIMEOUT must be >= 100ms');
        if (config.logging.retentionDays < 1) errors.push('SUPABASE_RETENTION_DAYS must be >= 1');
        if (config.performance.maxPoolSize < 1) errors.push('SUPABASE_MAX_POOL_SIZE must be >= 1');

        if (errors.length > 0) {
            logger.error('❌ Supabase configuration validation failed', { errors });
            return false;
        }

        logger.info('✅ Supabase configuration validation passed');
        return true;
    }

    /**
     * Get environment summary
     */
    getEnvironmentSummary() {
        const config = this.getAllConfig();
        return {
            enabled: config.isEnabled && config.logging.enabled,
            url: config.url ? `${config.url.substring(0, 20)}...` : 'Not set',
            hasServiceKey: !!config.serviceRoleKey,
            batchSize: config.logging.batchSize,
            batchTimeout: `${config.logging.batchTimeout}ms`,
            retentionDays: config.logging.retentionDays,
            enableRealtime: config.database.enableRealtime,
            enableRLS: config.database.enableRLS
        };
    }
}

module.exports = SupabaseConfig;
