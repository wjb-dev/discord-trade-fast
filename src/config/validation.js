// src/config/validation.js
const logger = require('../core/Logger');

class ConfigValidator {
    constructor() {
        this.validationRules = this.defineValidationRules();
        this.warnings = [];
        this.errors = [];
    }

    /**
     * Define validation rules for configuration
     * @returns {Object} - Validation rules
     */
    defineValidationRules() {
        return {
            discord: {
                token: {
                    required: true,
                    type: 'string',
                    minLength: 50,
                    pattern: /^[A-Za-z0-9._-]+$/,
                    description: 'Discord bot token'
                },
                clientId: {
                    required: true,
                    type: 'string',
                    pattern: /^\d+$/,
                    description: 'Discord application client ID'
                },
                guildId: {
                    required: false,
                    type: 'string',
                    pattern: /^\d+$/,
                    description: 'Discord guild ID (for development)'
                },
                prefix: {
                    required: false,
                    type: 'string',
                    minLength: 1,
                    maxLength: 5,
                    default: '!',
                    description: 'Bot command prefix'
                },
                maxResponseLength: {
                    required: false,
                    type: 'number',
                    min: 100,
                    max: 4096,
                    default: 2000,
                    description: 'Maximum response length in characters'
                },
                allowedChannels: {
                    required: false,
                    type: 'array',
                    itemType: 'string',
                    itemPattern: /^\d+$/,
                    description: 'Array of allowed channel IDs'
                },
                adminRoles: {
                    required: false,
                    type: 'array',
                    itemType: 'string',
                    minLength: 1,
                    description: 'Array of admin role names'
                }
            },
            ai: {
                apiKey: {
                    required: true,
                    type: 'string',
                    minLength: 20,
                    description: 'Google Gemini API key'
                },
                modelName: {
                    required: false,
                    type: 'string',
                    enum: ['gemini-pro', 'gemini-2.0-flash', 'gemini-1.5-pro'],
                    default: 'gemini-2.0-flash',
                    description: 'AI model name'
                },
                maxOutputTokens: {
                    required: false,
                    type: 'number',
                    min: 100,
                    max: 8192,
                    default: 2048,
                    description: 'Maximum output tokens'
                },
                temperature: {
                    required: false,
                    type: 'number',
                    min: 0,
                    max: 2,
                    default: 0.7,
                    description: 'AI model temperature'
                },
                maxRetries: {
                    required: false,
                    type: 'number',
                    min: 0,
                    max: 10,
                    default: 3,
                    description: 'Maximum API retry attempts'
                },
                timeout: {
                    required: false,
                    type: 'number',
                    min: 5000,
                    max: 120000,
                    default: 30000,
                    description: 'API timeout in milliseconds'
                }
            },
            rateLimiting: {
                cooldownTime: {
                    required: false,
                    type: 'number',
                    min: 1000,
                    max: 60000,
                    default: 3000,
                    description: 'Cooldown time in milliseconds'
                },
                maxRequestsPerMinute: {
                    required: false,
                    type: 'number',
                    min: 1,
                    max: 100,
                    default: 10,
                    description: 'Maximum requests per minute per user'
                }
            },
            chat: {
                maxHistoryPerChannel: {
                    required: false,
                    type: 'number',
                    min: 10,
                    max: 1000,
                    default: 50,
                    description: 'Maximum chat history per channel'
                },
                expandableResponseTTL: {
                    required: false,
                    type: 'number',
                    min: 60000,
                    max: 3600000,
                    default: 300000,
                    description: 'Expandable response TTL in milliseconds'
                },
                insightChance: {
                    required: false,
                    type: 'number',
                    min: 0,
                    max: 1,
                    default: 0.05,
                    description: 'Probability of generating periodic insights'
                },
                contextLookback: {
                    required: false,
                    type: 'number',
                    min: 5,
                    max: 100,
                    default: 10,
                    description: 'Number of messages to analyze for context'
                }
            },
            insights: {
                maxMessages: {
                    required: false,
                    type: 'number',
                    min: 10,
                    max: 1000,
                    default: 200,
                    description: 'Maximum messages for insights analysis'
                },
                minPermission: {
                    required: false,
                    type: 'string',
                    enum: ['SendMessages', 'ManageMessages', 'Administrator'],
                    default: 'ManageMessages',
                    description: 'Minimum permission for insights command'
                },
                roles: {
                    required: false,
                    type: 'array',
                    itemType: 'string',
                    description: 'Roles allowed to use insights command'
                }
            },
            app: {
                environment: {
                    required: false,
                    type: 'string',
                    enum: ['development', 'staging', 'production'],
                    default: 'development',
                    description: 'Application environment'
                },
                logLevel: {
                    required: false,
                    type: 'string',
                    enum: ['error', 'warn', 'info', 'debug'],
                    default: 'info',
                    description: 'Logging level'
                },
                enableHealthCheck: {
                    required: false,
                    type: 'boolean',
                    default: true,
                    description: 'Enable health check server'
                },
                healthCheckPort: {
                    required: false,
                    type: 'number',
                    min: 1000,
                    max: 65535,
                    default: 3000,
                    description: 'Health check server port'
                }
            },
            services: {
                marketData: {
                    required: false,
                    type: 'string',
                    pattern: /^https?:\/\/.+/,
                    description: 'Market data service URL'
                },
                sentiment: {
                    required: false,
                    type: 'string',
                    pattern: /^https?:\/\/.+/,
                    description: 'Sentiment analysis service URL'
                },
                prediction: {
                    required: false,
                    type: 'string',
                    pattern: /^https?:\/\/.+/,
                    description: 'Prediction model service URL'
                },
                news: {
                    required: false,
                    type: 'string',
                    pattern: /^https?:\/\/.+/,
                    description: 'News service URL'
                },
                technicalAnalysis: {
                    required: false,
                    type: 'string',
                    pattern: /^https?:\/\/.+/,
                    description: 'Technical analysis service URL'
                },
                riskAssessment: {
                    required: false,
                    type: 'string',
                    pattern: /^https?:\/\/.+/,
                    description: 'Risk assessment service URL'
                }
            }
        };
    }

    /**
     * Validate complete configuration
     * @param {Object} config - Configuration object to validate
     * @returns {Object} - Validation result
     */
    validate(config) {
        this.warnings = [];
        this.errors = [];

        // Validate each section
        Object.entries(this.validationRules).forEach(([section, rules]) => {
            const sectionConfig = config[section] || {};
            this.validateSection(section, sectionConfig, rules);
        });

        // Cross-section validation
        this.performCrossValidation(config);

        // Environment-specific validation
        this.performEnvironmentValidation(config);

        const result = {
            valid: this.errors.length === 0,
            errors: this.errors,
            warnings: this.warnings,
            summary: this.generateValidationSummary()
        };

        if (result.valid) {
            logger.info('Configuration validation passed', {
                warnings: this.warnings.length,
                sections: Object.keys(this.validationRules).length
            });
        } else {
            logger.error('Configuration validation failed', {
                errors: this.errors.length,
                warnings: this.warnings.length
            });
        }

        return result;
    }

    /**
     * Validate a configuration section
     * @param {string} sectionName - Section name
     * @param {Object} sectionConfig - Section configuration
     * @param {Object} rules - Validation rules for section
     */
    validateSection(sectionName, sectionConfig, rules) {
        Object.entries(rules).forEach(([key, rule]) => {
            const value = sectionConfig[key];
            const fieldPath = `${sectionName}.${key}`;

            // Check required fields
            if (rule.required && (value === undefined || value === null || value === '')) {
                this.addError(`Required field '${fieldPath}' is missing or empty`);
                return;
            }

            // Skip validation if field is optional and not provided
            if (!rule.required && (value === undefined || value === null)) {
                return;
            }

            // Validate type
            this.validateType(fieldPath, value, rule);

            // Validate specific constraints
            this.validateConstraints(fieldPath, value, rule);
        });
    }

    /**
     * Validate field type
     * @param {string} fieldPath - Field path
     * @param {any} value - Field value
     * @param {Object} rule - Validation rule
     */
    validateType(fieldPath, value, rule) {
        const actualType = Array.isArray(value) ? 'array' : typeof value;

        if (rule.type !== actualType) {
            this.addError(`Field '${fieldPath}' must be of type '${rule.type}', got '${actualType}'`);
            return false;
        }

        return true;
    }

    /**
     * Validate field constraints
     * @param {string} fieldPath - Field path
     * @param {any} value - Field value
     * @param {Object} rule - Validation rule
     */
    validateConstraints(fieldPath, value, rule) {
        // String constraints
        if (rule.type === 'string') {
            this.validateStringConstraints(fieldPath, value, rule);
        }

        // Number constraints
        if (rule.type === 'number') {
            this.validateNumberConstraints(fieldPath, value, rule);
        }

        // Array constraints
        if (rule.type === 'array') {
            this.validateArrayConstraints(fieldPath, value, rule);
        }

        // Enum constraints
        if (rule.enum) {
            this.validateEnumConstraints(fieldPath, value, rule);
        }

        // Pattern constraints
        if (rule.pattern) {
            this.validatePatternConstraints(fieldPath, value, rule);
        }
    }

    /**
     * Validate string constraints
     * @param {string} fieldPath - Field path
     * @param {string} value - Field value
     * @param {Object} rule - Validation rule
     */
    validateStringConstraints(fieldPath, value, rule) {
        if (rule.minLength && value.length < rule.minLength) {
            this.addError(`Field '${fieldPath}' must be at least ${rule.minLength} characters long`);
        }

        if (rule.maxLength && value.length > rule.maxLength) {
            this.addError(`Field '${fieldPath}' must be no more than ${rule.maxLength} characters long`);
        }
    }

    /**
     * Validate number constraints
     * @param {string} fieldPath - Field path
     * @param {number} value - Field value
     * @param {Object} rule - Validation rule
     */
    validateNumberConstraints(fieldPath, value, rule) {
        if (rule.min !== undefined && value < rule.min) {
            this.addError(`Field '${fieldPath}' must be at least ${rule.min}`);
        }

        if (rule.max !== undefined && value > rule.max) {
            this.addError(`Field '${fieldPath}' must be no more than ${rule.max}`);
        }

        if (!Number.isFinite(value)) {
            this.addError(`Field '${fieldPath}' must be a finite number`);
        }
    }

    /**
     * Validate array constraints
     * @param {string} fieldPath - Field path
     * @param {Array} value - Field value
     * @param {Object} rule - Validation rule
     */
    validateArrayConstraints(fieldPath, value, rule) {
        if (rule.minLength && value.length < rule.minLength) {
            this.addError(`Field '${fieldPath}' must have at least ${rule.minLength} items`);
        }

        if (rule.maxLength && value.length > rule.maxLength) {
            this.addError(`Field '${fieldPath}' must have no more than ${rule.maxLength} items`);
        }

        // Validate array items
        if (rule.itemType) {
            value.forEach((item, index) => {
                const itemType = typeof item;
                if (itemType !== rule.itemType) {
                    this.addError(`Field '${fieldPath}[${index}]' must be of type '${rule.itemType}', got '${itemType}'`);
                }

                if (rule.itemPattern && itemType === 'string' && !rule.itemPattern.test(item)) {
                    this.addError(`Field '${fieldPath}[${index}]' does not match required pattern`);
                }
            });
        }
    }

    /**
     * Validate enum constraints
     * @param {string} fieldPath - Field path
     * @param {any} value - Field value
     * @param {Object} rule - Validation rule
     */
    validateEnumConstraints(fieldPath, value, rule) {
        if (!rule.enum.includes(value)) {
            this.addError(`Field '${fieldPath}' must be one of: ${rule.enum.join(', ')}`);
        }
    }

    /**
     * Validate pattern constraints
     * @param {string} fieldPath - Field path
     * @param {string} value - Field value
     * @param {Object} rule - Validation rule
     */
    validatePatternConstraints(fieldPath, value, rule) {
        if (typeof value === 'string' && !rule.pattern.test(value)) {
            this.addError(`Field '${fieldPath}' does not match required pattern`);
        }
    }

    /**
     * Perform cross-section validation
     * @param {Object} config - Full configuration
     */
    performCrossValidation(config) {
        // Health check port validation
        if (config.app?.enableHealthCheck && !config.app?.healthCheckPort) {
            this.addWarning('Health check is enabled but no port is specified');
        }

        // Development vs production checks
        if (config.app?.environment === 'production') {
            if (config.app?.logLevel === 'debug') {
                this.addWarning('Debug logging is enabled in production environment');
            }

            if (!config.discord?.guildId) {
                // This is normal for production
            } else {
                this.addWarning('Guild ID is set in production environment (should use global commands)');
            }
        }

        // Discord token format validation
        if (config.discord?.token) {
            this.validateDiscordToken(config.discord.token);
        }

        // AI configuration consistency
        this.validateAIConfiguration(config.ai || {});

        // Rate limiting consistency
        this.validateRateLimitingConfiguration(config.rateLimiting || {});
    }

    /**
     * Perform environment-specific validation
     * @param {Object} config - Full configuration
     */
    performEnvironmentValidation(config) {
        const env = config.app?.environment || 'development';

        switch (env) {
            case 'production':
                this.validateProductionEnvironment(config);
                break;
            case 'development':
                this.validateDevelopmentEnvironment(config);
                break;
            case 'staging':
                this.validateStagingEnvironment(config);
                break;
        }
    }

    /**
     * Validate Discord token format
     * @param {string} token - Discord token
     */
    validateDiscordToken(token) {
        // Discord bot tokens have a specific format
        const tokenParts = token.split('.');
        if (tokenParts.length !== 3) {
            this.addError('Discord token appears to be invalid (incorrect format)');
            return;
        }

        // Check if it looks like a user token (should start with a letter)
        if (/^[a-zA-Z]/.test(token)) {
            this.addError('Discord token appears to be a user token, not a bot token');
        }
    }

    /**
     * Validate AI configuration consistency
     * @param {Object} aiConfig - AI configuration
     */
    validateAIConfiguration(aiConfig) {
        // Check if temperature is appropriate for the use case
        if (aiConfig.temperature > 1.0) {
            this.addWarning('High AI temperature (>1.0) may produce inconsistent responses');
        }

        // Check token limits vs response length
        if (aiConfig.maxOutputTokens && aiConfig.maxOutputTokens < 100) {
            this.addWarning('Very low maxOutputTokens may result in truncated responses');
        }

        // Check timeout vs retries
        if (aiConfig.timeout && aiConfig.maxRetries) {
            const totalTime = aiConfig.timeout * aiConfig.maxRetries;
            if (totalTime > 120000) { // 2 minutes
                this.addWarning('AI timeout * retries may result in very long wait times');
            }
        }
    }

    /**
     * Validate rate limiting configuration
     * @param {Object} rateLimitConfig - Rate limiting configuration
     */
    validateRateLimitingConfiguration(rateLimitConfig) {
        // Check if cooldown is reasonable
        if (rateLimitConfig.cooldownTime && rateLimitConfig.cooldownTime > 30000) {
            this.addWarning('Very long cooldown time may frustrate users');
        }

        // Check if rate limiting is too restrictive
        if (rateLimitConfig.maxRequestsPerMinute && rateLimitConfig.maxRequestsPerMinute < 3) {
            this.addWarning('Very low request limit may be too restrictive');
        }
    }

    /**
     * Validate production environment specific requirements
     * @param {Object} config - Full configuration
     */
    validateProductionEnvironment(config) {
        // Security checks
        if (config.app?.logLevel === 'debug') {
            this.addWarning('Debug logging in production may expose sensitive information');
        }

        // Performance checks
        if (config.chat?.maxHistoryPerChannel > 200) {
            this.addWarning('Large chat history in production may impact memory usage');
        }

        // Required services in production
        if (!config.app?.enableHealthCheck) {
            this.addWarning('Health checks are recommended for production deployment');
        }
    }

    /**
     * Validate development environment
     * @param {Object} config - Full configuration
     */
    validateDevelopmentEnvironment(config) {
        if (!config.discord?.guildId) {
            this.addWarning('Guild ID not set - commands will be deployed globally (slower in development)');
        }
    }

    /**
     * Validate staging environment
     * @param {Object} config - Full configuration
     */
    validateStagingEnvironment(config) {
        // Similar to production but with some flexibility
        if (config.app?.logLevel === 'debug') {
            // This is okay in staging
        }
    }

    /**
     * Add validation error
     * @param {string} message - Error message
     */
    addError(message) {
        this.errors.push({
            type: 'error',
            message,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Add validation warning
     * @param {string} message - Warning message
     */
    addWarning(message) {
        this.warnings.push({
            type: 'warning',
            message,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Generate validation summary
     * @returns {Object} - Validation summary
     */
    generateValidationSummary() {
        return {
            totalRules: this.countTotalRules(),
            sectionsValidated: Object.keys(this.validationRules).length,
            errorsFound: this.errors.length,
            warningsFound: this.warnings.length,
            validationTime: new Date().toISOString()
        };
    }

    /**
     * Count total validation rules
     * @returns {number} - Total number of rules
     */
    countTotalRules() {
        let count = 0;
        Object.values(this.validationRules).forEach(section => {
            count += Object.keys(section).length;
        });
        return count;
    }

    /**
     * Get validation rules documentation
     * @returns {Object} - Documentation for all rules
     */
    getDocumentation() {
        const docs = {};

        Object.entries(this.validationRules).forEach(([section, rules]) => {
            docs[section] = {};
            Object.entries(rules).forEach(([key, rule]) => {
                docs[section][key] = {
                    description: rule.description,
                    required: rule.required,
                    type: rule.type,
                    default: rule.default,
                    constraints: this.extractConstraints(rule)
                };
            });
        });

        return docs;
    }

    /**
     * Extract constraints from rule
     * @param {Object} rule - Validation rule
     * @returns {Object} - Extracted constraints
     */
    extractConstraints(rule) {
        const constraints = {};

        ['min', 'max', 'minLength', 'maxLength', 'enum', 'pattern'].forEach(constraint => {
            if (rule[constraint] !== undefined) {
                constraints[constraint] = rule[constraint];
            }
        });

        return constraints;
    }

    /**
     * Suggest fixes for validation errors
     * @param {Array} errors - Validation errors
     * @returns {Array} - Suggested fixes
     */
    suggestFixes(errors) {
        return errors.map(error => {
            const suggestion = this.generateSuggestion(error.message);
            return {
                error: error.message,
                suggestion,
                severity: 'error'
            };
        });
    }

    /**
     * Generate suggestion for an error
     * @param {string} errorMessage - Error message
     * @returns {string} - Suggested fix
     */
    generateSuggestion(errorMessage) {
        if (errorMessage.includes('is missing')) {
            return 'Add the required field to your configuration or .env file';
        }

        if (errorMessage.includes('must be of type')) {
            return 'Check the data type of the field in your configuration';
        }

        if (errorMessage.includes('does not match required pattern')) {
            return 'Verify the format of the field value';
        }

        if (errorMessage.includes('must be at least')) {
            return 'Increase the value to meet the minimum requirement';
        }

        if (errorMessage.includes('must be no more than')) {
            return 'Decrease the value to meet the maximum requirement';
        }

        return 'Review the configuration documentation for this field';
    }
}

module.exports = ConfigValidator;