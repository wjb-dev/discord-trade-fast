// src/ai/ToolOrchestrator.js
const logger = require('../../core/Logger');

class ToolOrchestrator {
    constructor(aiProcessor) {
        this.aiProcessor = aiProcessor;
        this.toolsByName = aiProcessor.toolsByName;
        this.executionStats = {
            workflows: 0,
            toolCalls: 0,
            cacheHits: 0
        };
    }

    /**
     * Analyze query and determine optimal tool workflow
     */
    planToolWorkflow(query, context = {}) {
        const workflow = {
            strategy: 'single', // single, parallel, sequential
            tools: [],
            priority: 'standard' // standard, urgent, background
        };

        // Detect query patterns
        const patterns = this.analyzeQueryPatterns(query, context);

        if (patterns.hasSymbol && patterns.needsAnalysis) {
            workflow.strategy = 'sequential';
            workflow.tools = [
                { name: 'get_comprehensive_data', args: { symbol: patterns.symbol } },
                { name: 'web_search', args: { query: `${patterns.symbol} news today` } },
                { name: 'get_chat_history', args: { limit: 10 } }
            ];
        } else if (patterns.hasSymbol && patterns.isPriceCheck) {
            workflow.strategy = 'single';
            workflow.tools = [
                { name: 'get_price', args: { symbol: patterns.symbol } }
            ];
        } else if (patterns.isMarketQuery) {
            workflow.strategy = 'parallel';
            workflow.tools = [
                { name: 'web_search', args: { query: 'market news today' } },
                { name: 'get_channel_context', args: {} }
            ];
        } else if (patterns.needsContext) {
            workflow.strategy = 'single';
            workflow.tools = [
                { name: 'get_chat_history', args: { limit: 5 } }
            ];
        }

        return workflow;
    }

    /**
     * Execute tool workflow with intelligent orchestration
     */
    async executeWorkflow(workflow, channelId, query) {
        this.executionStats.workflows++;
        const results = {};

        try {
            switch (workflow.strategy) {
                case 'sequential':
                    return await this.executeSequential(workflow.tools, channelId, results);

                case 'parallel':
                    return await this.executeParallel(workflow.tools, channelId, results);

                case 'single':
                default:
                    return await this.executeSingle(workflow.tools[0], channelId, results);
            }
        } catch (error) {
            logger.error('Tool workflow execution failed:', error);
            return { success: false, error: error.message };
        }
    }

    async executeSequential(tools, channelId, results) {
        for (const toolConfig of tools) {
            // Auto-inject channelId for Discord tools
            if (this.isDiscordTool(toolConfig.name)) {
                toolConfig.args.channelId = channelId;
            }

            const result = await this.executeTool(toolConfig);
            results[toolConfig.name] = result;

            // Use previous results to enhance next tool calls
            if (toolConfig.name === 'get_comprehensive_data' && result.symbol) {
                // Update subsequent tools with symbol info
                this.enhanceToolsWithSymbol(tools, result.symbol);
            }
        }
        return { success: true, results, strategy: 'sequential' };
    }

    async executeParallel(tools, channelId, results) {
        // Auto-inject channelId for Discord tools
        tools.forEach(tool => {
            if (this.isDiscordTool(tool.name)) {
                tool.args.channelId = channelId;
            }
        });

        const promises = tools.map(tool => this.executeTool(tool));
        const toolResults = await Promise.allSettled(promises);

        tools.forEach((tool, index) => {
            const result = toolResults[index];
            results[tool.name] = result.status === 'fulfilled' ?
                result.value : { error: result.reason.message };
        });

        return { success: true, results, strategy: 'parallel' };
    }

    async executeSingle(toolConfig, channelId, results) {
        if (this.isDiscordTool(toolConfig.name)) {
            toolConfig.args.channelId = channelId;
        }

        const result = await this.executeTool(toolConfig);
        results[toolConfig.name] = result;
        return { success: true, results, strategy: 'single' };
    }

    async executeTool(toolConfig) {
        this.executionStats.toolCalls++;
        const tool = this.toolsByName[toolConfig.name];

        if (!tool) {
            throw new Error(`Tool '${toolConfig.name}' not found`);
        }

        try {
            const result = await tool.func(toolConfig.args);
            return typeof result === 'string' ? JSON.parse(result) : result;
        } catch (error) {
            logger.warn(`Tool ${toolConfig.name} failed:`, error.message);
            return { error: error.message };
        }
    }

    analyzeQueryPatterns(query, context) {
        const patterns = {
            hasSymbol: false,
            symbol: null,
            isPriceCheck: false,
            needsAnalysis: false,
            isMarketQuery: false,
            needsContext: false
        };

        // Symbol detection
        const symbolMatch = query.match(/\$?([A-Z]{1,6})\b/);
        if (symbolMatch) {
            patterns.hasSymbol = true;
            patterns.symbol = symbolMatch[1];
        }

        // Query type detection
        const lowerQuery = query.toLowerCase();

        if (/\b(price|quote|cost|trading at)\b/.test(lowerQuery)) {
            patterns.isPriceCheck = true;
        }

        if (/\b(analysis|analyze|research|deep dive|detailed|comprehensive)\b/.test(lowerQuery)) {
            patterns.needsAnalysis = true;
        }

        if (/\b(market|economy|sector|index|overall|general)\b/.test(lowerQuery)) {
            patterns.isMarketQuery = true;
        }

        if (/\b(expand|elaborate|context|previous|recent|chat|discussion)\b/.test(lowerQuery)) {
            patterns.needsContext = true;
        }

        return patterns;
    }

    isDiscordTool(toolName) {
        return ['get_chat_history', 'get_channel_context', 'get_user_activity', 'get_channel_stats']
            .includes(toolName);
    }

    enhanceToolsWithSymbol(tools, symbol) {
        tools.forEach(tool => {
            if (tool.name === 'web_search' && tool.args.query) {
                tool.args.query = tool.args.query.replace('${symbol}', symbol);
            }
        });
    }

    getStats() {
        return this.executionStats;
    }
}

module.exports = ToolOrchestrator;