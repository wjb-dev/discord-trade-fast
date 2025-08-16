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
        const workflowId = `workflow_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        logger.info('🛠️ Planning Tool Workflow', {
            workflowId,
            query: query.substring(0, 100) + (query.length > 100 ? '...' : ''),
            contextKeys: Object.keys(context),
            availableTools: Object.keys(this.toolsByName || {})
        });

        const workflow = {
            id: workflowId,
            strategy: 'single', // single, parallel, sequential
            tools: [],
            priority: 'standard' // standard, urgent, background
        };

        // Detect query patterns
        const patterns = this.analyzeQueryPatterns(query, context);
        
        logger.info('🔍 Query Patterns Detected', {
            workflowId,
            patterns,
            queryLength: query.length
        });

        if (patterns.hasSymbol && patterns.needsAnalysis) {
            workflow.strategy = 'sequential';
            workflow.tools = [
                { name: 'get_comprehensive_data', args: { symbol: patterns.symbol } },
                { name: 'web_search', args: { query: `${patterns.symbol} news today` } },
                { name: 'get_chat_history', args: { limit: 10 } }
            ];
            logger.info('📊 Sequential Analysis Workflow Planned', {
                workflowId,
                strategy: workflow.strategy,
                tools: workflow.tools.map(t => t.name),
                symbol: patterns.symbol
            });
        } else if (patterns.hasSymbol && patterns.isPriceCheck) {
            workflow.strategy = 'single';
            workflow.tools = [
                { name: 'get_price', args: { symbol: patterns.symbol } }
            ];
            logger.info('💰 Single Price Check Workflow Planned', {
                workflowId,
                strategy: workflow.strategy,
                tools: workflow.tools.map(t => t.name),
                symbol: patterns.symbol
            });
        } else if (patterns.isMarketQuery) {
            workflow.strategy = 'parallel';
            workflow.tools = [
                { name: 'web_search', args: { query: 'market news today' } },
                { name: 'get_channel_context', args: {} }
            ];
            logger.info('📈 Parallel Market Query Workflow Planned', {
                workflowId,
                strategy: workflow.strategy,
                tools: workflow.tools.map(t => t.name)
            });
        } else if (patterns.needsContext) {
            workflow.strategy = 'single';
            workflow.tools = [
                { name: 'get_chat_history', args: { limit: 5 } }
            ];
            logger.info('💬 Context Workflow Planned', {
                workflowId,
                strategy: workflow.strategy,
                tools: workflow.tools.map(t => t.name)
            });
        }

        logger.info('✅ Tool Workflow Planning Complete', {
            workflowId,
            finalStrategy: workflow.strategy,
            finalToolCount: workflow.tools.length,
            finalTools: workflow.tools.map(t => t.name)
        });

        return workflow;
    }

    /**
     * Execute tool workflow with intelligent orchestration
     */
    async executeWorkflow(workflow, channelId, query) {
        this.executionStats.workflows++;
        const results = {};
        
        logger.info('🚀 Executing Tool Workflow', {
            workflowId: workflow.id,
            strategy: workflow.strategy,
            toolCount: workflow.tools.length,
            tools: workflow.tools.map(t => t.name),
            channelId,
            query: query?.substring(0, 100) || 'N/A'
        });

        try {
            let result;
            switch (workflow.strategy) {
                case 'sequential':
                    result = await this.executeSequential(workflow.tools, channelId, results, workflow.id);
                    break;
                case 'parallel':
                    result = await this.executeParallel(workflow.tools, channelId, results, workflow.id);
                    break;
                case 'single':
                default:
                    result = await this.executeSingle(workflow.tools[0], channelId, results, workflow.id);
                    break;
            }
            
            logger.info('✅ Tool Workflow Execution Complete', {
                workflowId: workflow.id,
                success: result.success,
                resultCount: Object.keys(result.results || {}).length,
                strategy: workflow.strategy
            });
            
            return result;
        } catch (error) {
            logger.error('❌ Tool Workflow Execution Failed', {
                workflowId: workflow.id,
                error: error.message,
                stack: error.stack,
                strategy: workflow.strategy
            });
            return { success: false, error: error.message };
        }
    }

    async executeSequential(tools, channelId, results, workflowId) {
        logger.info('🔄 Executing Sequential Tool Workflow', {
            workflowId,
            toolCount: tools.length,
            tools: tools.map(t => t.name)
        });
        
        for (let i = 0; i < tools.length; i++) {
            const toolConfig = tools[i];
            logger.info(`🛠️ Executing Sequential Tool ${i + 1}/${tools.length}`, {
                workflowId,
                toolName: toolConfig.name,
                toolIndex: i + 1,
                totalTools: tools.length
            });
            
            // Auto-inject channelId for Discord tools
            if (this.isDiscordTool(toolConfig.name)) {
                toolConfig.args.channelId = channelId;
                logger.info('🔧 Auto-injected channelId for Discord tool', {
                    workflowId,
                    toolName: toolConfig.name
                });
            }

            const result = await this.executeTool(toolConfig, workflowId);
            results[toolConfig.name] = result;
            
            logger.info(`✅ Sequential Tool ${i + 1}/${tools.length} Completed`, {
                workflowId,
                toolName: toolConfig.name,
                success: result.success,
                resultSize: JSON.stringify(result).length
            });

            // Use previous results to enhance next tool calls
            if (toolConfig.name === 'get_comprehensive_data' && result.symbol) {
                // Update subsequent tools with symbol info
                this.enhanceToolsWithSymbol(tools, result.symbol);
                logger.info('🔧 Enhanced subsequent tools with symbol info', {
                    workflowId,
                    symbol: result.symbol
                });
            }
        }
        
        logger.info('✅ Sequential Tool Workflow Complete', {
            workflowId,
            completedTools: Object.keys(results),
            resultCount: Object.keys(results).length
        });
        
        return { success: true, results, strategy: 'sequential' };
    }

    async executeParallel(tools, channelId, results, workflowId) {
        logger.info('⚡ Executing Parallel Tool Workflow', {
            workflowId,
            toolCount: tools.length,
            tools: tools.map(t => t.name)
        });
        
        const toolPromises = tools.map(async (toolConfig, index) => {
            logger.info(`🛠️ Starting Parallel Tool ${index + 1}/${tools.length}`, {
                workflowId,
                toolName: toolConfig.name,
                toolIndex: index + 1,
                totalTools: tools.length
            });
            
            // Auto-inject channelId for Discord tools
            if (this.isDiscordTool(toolConfig.name)) {
                toolConfig.args.channelId = channelId;
            }

            try {
                const result = await this.executeTool(toolConfig, workflowId);
                logger.info(`✅ Parallel Tool ${index + 1}/${tools.length} Completed`, {
                    workflowId,
                    toolName: toolConfig.name,
                    success: result.success,
                    resultSize: JSON.stringify(result).length
                });
                return { toolName: toolConfig.name, result, success: true };
            } catch (error) {
                logger.error(`❌ Parallel Tool ${index + 1}/${tools.length} Failed`, {
                    workflowId,
                    toolName: toolConfig.name,
                    error: error.message
                });
                return { toolName: toolConfig.name, result: { error: error.message }, success: false };
            }
        });

        const parallelResults = await Promise.all(toolPromises);
        
        // Convert to results object
        parallelResults.forEach(({ toolName, result }) => {
            results[toolName] = result;
        });
        
        logger.info('✅ Parallel Tool Workflow Complete', {
            workflowId,
            completedTools: Object.keys(results),
            resultCount: Object.keys(results).length,
            successCount: parallelResults.filter(r => r.success).length,
            failureCount: parallelResults.filter(r => !r.success).length
        });
        
        return { success: true, results, strategy: 'parallel' };
    }

    async executeSingle(toolConfig, channelId, results, workflowId) {
        logger.info('🛠️ Executing Single Tool', {
            workflowId,
            toolName: toolConfig.name,
            channelId
        });
        
        // Auto-inject channelId for Discord tools
        if (this.isDiscordTool(toolConfig.name)) {
            toolConfig.args.channelId = channelId;
            logger.info('🔧 Auto-injected channelId for Discord tool', {
                workflowId,
                toolName: toolConfig.name
            });
        }

        const result = await this.executeTool(toolConfig, workflowId);
        results[toolConfig.name] = result;
        
        logger.info('✅ Single Tool Execution Complete', {
            workflowId,
            toolName: toolConfig.name,
            success: result.success,
            resultSize: JSON.stringify(result).length
        });
        
        return { success: true, results, strategy: 'single' };
    }

    async executeTool(toolConfig, workflowId) {
        const { name, args } = toolConfig;
        const tool = this.toolsByName?.[name];
        
        if (!tool) {
            logger.error('❌ Tool Not Found', {
                workflowId,
                toolName: name,
                availableTools: Object.keys(this.toolsByName || {})
            });
            return { error: `Tool '${name}' not found` };
        }
        
        logger.info('🛠️ Executing Individual Tool', {
            workflowId,
            toolName: name,
            args: JSON.stringify(args),
            toolType: tool.constructor?.name || 'unknown'
        });
        
        try {
            const startTime = Date.now();
            const result = await tool.func(args);
            const executionTime = Date.now() - startTime;
            
            logger.info('✅ Individual Tool Execution Success', {
                workflowId,
                toolName: name,
                executionTime: `${executionTime}ms`,
                resultType: typeof result,
                resultSize: JSON.stringify(result).length,
                hasError: result?.error ? true : false
            });
            
            return result;
        } catch (error) {
            logger.error('❌ Individual Tool Execution Failed', {
                workflowId,
                toolName: name,
                error: error.message,
                stack: error.stack,
                args: JSON.stringify(args)
            });
            return { error: error.message, stack: error.stack };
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