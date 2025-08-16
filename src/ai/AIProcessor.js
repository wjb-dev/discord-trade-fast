// src/ai/AIProcessor.js
const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');
const { ChatDeepSeek } = require("@langchain/deepseek");
const { HumanMessage, AIMessage, ToolMessage, SystemMessage } = require('@langchain/core/messages');
const config = require('../config');
const constants = require('../config/constants');
const logger = require('../core/Logger');
const AILoggingService = require('../core/AILoggingService');
const PromptTemplates = require('./templates/PromptTemplates');
// Legacy import for fallback
const { buildMarketDataTools } = require('./tools/market/marketDataTools');
const ToolOrchestrator = require('./tools/ToolOrchestrator');
const { buildDiscordTools } = require('./tools/discord/discordTools');
const CacheManager = require('../core/CacheManager');
const ContextManager = require('./ContextManager');
const ResponseProcessor = require('./ResponseProcessor');
const ErrorHandler = require('./ErrorHandler');
const QueryOrchestrator = require('./QueryOrchestrator');
const ResponseFormatter = require('./ResponseFormatter');

class AIProcessor {
    /**
     * @param {Object} deps
     * @param {import('../services/MarketDataService').MarketDataService} deps.marketDataClient
     * @param {Object} deps.discordClient - Discord client wrapper
     * @param {Object} deps.chatHistoryManager - Chat history manager
     * @param {Object} deps.contextAnalyzer - Context analyzer
     */
    constructor(deps = {}) {
        this.aiConfig = config.getAIConfig();
        this.model = this.initializeModel();
        this.expandableResponses = new Map(); // messageId -> expandable content
        this.channelExpandables = new Map(); // channelId -> array of recent expandable message IDs
        this.promptTemplates = new PromptTemplates();
        this.cacheManager = new CacheManager();
        
        // Initialize Supabase logging service if available
        this.aiLoggingService = deps.supabaseService ? new AILoggingService(deps.supabaseService) : null;
        
        if (this.aiLoggingService) {
            logger.info('📊 Supabase AI Logging Service initialized');
        } else {
            logger.info('📝 Supabase AI Logging Service not available, using file logging only');
        }

        // Store dependencies for tool access
        this.deps = deps;
        this.marketDataClient = deps.marketDataClient;
        this.discordClient = deps.discordClient;
        this.chatHistoryManager = deps.chatHistoryManager;
        this.contextAnalyzer = deps.contextAnalyzer;
        
        // Initialize response processing and error handling
        this.responseProcessor = new ResponseProcessor();
        this.errorHandler = new ErrorHandler();
        
        // Initialize optimized query orchestration and response formatting
        this.queryOrchestrator = new QueryOrchestrator(this.marketDataClient);
        this.responseFormatter = new ResponseFormatter();
        this.contextManager = new ContextManager(this.chatHistoryManager, this.contextAnalyzer);

        // Build tool sets - NEW API
        let market = { tools: [], toolsByName: {} };
        
        if (this.marketDataClient) {
            try {
                // Make market data service globally available for tools
                global.marketDataService = this.marketDataClient;
                
                // Import new market data tools synchronously
                const { marketDataTools } = require('./tools/market/marketDataTools.js');
                market.tools = marketDataTools;
                
                // Create toolsByName mapping
                market.toolsByName = Object.fromEntries(marketDataTools.map(t => [t.name, t]));
            } catch (error) {
                logger.error('❌ Failed to load new market data tools, falling back to legacy', { 
                    error: error.message,
                    stack: error.stack 
                });
                // Fallback to legacy tools if needed
                market = buildMarketDataTools(this.marketDataClient);
            }
        } else {
            logger.warn('⚠️ No market data client available, skipping market data tools');
        }

        // Tavily web search tool
        const { buildWebSearchTool } = require('./tools/web/webSearchTools');
        const webSearch = buildWebSearchTool({
            apiKey: deps.tavilyApiKey || process.env.TAVILY_API_KEY,
            endpoint: deps.tavilyEndpoint || process.env.TAVILY_BASE_URL,
            timeoutMs: deps.tavilyTimeoutMs || constants.SERVICE_TIMEOUTS.WEB_SEARCH,
            defaultMaxResults: 5,
        });

        // Discord tools for chat history and context
        const discord = buildDiscordTools({
            discordClient: this.discordClient,
            chatHistoryManager: this.chatHistoryManager,
            contextAnalyzer: this.contextAnalyzer
        });

        // Merge tools & maps
        this.tools = [...market.tools, ...webSearch.tools, ...discord.tools];
        this.toolsByName = { ...market.toolsByName, ...webSearch.toolsByName, ...discord.toolsByName };

        // Bind to model for tool-calling
        this.modelWithTools = this.model.bindTools(this.tools);
        this.toolOrchestrator = new ToolOrchestrator(this);


        // Log available tools
        try {
            const toolNames = this.tools.map(t => t.name);
            logger.info('AI tools registered', { tools: toolNames });
        } catch {
            // no-op
        }

        this.startCleanupTimer();
    }

    /**
     * Initialize the AI model
     * @returns {ChatDeepSeek} - Initialized model
     */
    initializeModel() {
        // return new ChatGoogleGenerativeAI({
        //     modelName: this.aiConfig.modelName,
        //     maxOutputTokens: this.aiConfig.maxOutputTokens,
        //     temperature: this.aiConfig.temperature,
        //     apiKey: this.aiConfig.apiKey,
        //     maxRetries: this.aiConfig.maxRetries,
        //     timeout: this.aiConfig.timeout,
        // });
        return new ChatDeepSeek({
            apiKey: process.env.DEEPSEEK_API_KEY,
            model: "deepseek-chat",
            timeout: constants.SERVICE_TIMEOUTS.AI_MODEL,
            temperature: 0.7,
            maxTokens: 2048,
        });
    }

    /**
     * Process AI query with optimized orchestration (NEW)
     */
    async processQueryOptimized(query, channelId, messageId, context = {}, chatContext = {}) {
        const startTime = Date.now();
        const userId = context.userId || 'unknown';

        try {
            logger.info('Starting optimized query processing', { 
                query, 
                channelId, 
                userId,
                messageId 
            });

            // Use the new QueryOrchestrator for market data queries
            if (this.isMarketDataQuery(query)) {
                return await this.processMarketDataQuery(query, channelId, messageId, context, chatContext, userId);
            }

            // Fall back to traditional AI processing for non-market data queries
            return await this.processQuery(query, channelId, messageId, context, chatContext);

        } catch (error) {
            logger.error('Optimized query processing failed', { 
                error: error.message, 
                query, 
                channelId 
            });
            
            // Fall back to traditional processing
            return await this.processQuery(query, channelId, messageId, context, chatContext);
        }
    }

    /**
     * Check if query is market data related
     */
    isMarketDataQuery(query) {
        const marketKeywords = [
            'price', 'quote', 'stock', 'ticker', 'symbol',
            'analyze', 'technical', 'pattern', 'news', 'performance',
            'change', 'volume', 'trend', 'support', 'resistance',
            'expand', 'more', 'deeper', 'complete', 'full'
        ];
        
        const queryLower = query.toLowerCase();
        return marketKeywords.some(keyword => queryLower.includes(keyword));
    }

    /**
     * Process market data query using optimized orchestration
     */
    async processMarketDataQuery(query, channelId, messageId, context, chatContext, userId) {
        const startTime = Date.now();

        try {
            // Use QueryOrchestrator for optimal data fetching
            const orchestrationResult = await this.queryOrchestrator.orchestrateQuery(
                query, 
                userId, 
                channelId
            );

            // Format response using ResponseFormatter
            let formattedResponse;
            
            if (query.toLowerCase().includes('expand')) {
                // Get original query from context for expand requests
                const originalQuery = context.originalQuery || 'Get market data';
                formattedResponse = this.responseFormatter.formatExpandResponse(
                    orchestrationResult, 
                    originalQuery
                );
            } else {
                formattedResponse = this.responseFormatter.formatMainResponse(
                    orchestrationResult, 
                    query
                );
            }

            // Store for potential expand requests
            this.expandableResponses.set(messageId, {
                orchestrationResult,
                originalQuery: query,
                timestamp: Date.now()
            });

            // Update channel expandables
            if (!this.channelExpandables.has(channelId)) {
                this.channelExpandables.set(channelId, []);
            }
            const channelExpandables = this.channelExpandables.get(channelId);
            channelExpandables.push(messageId);
            if (channelExpandables.length > 10) {
                channelExpandables.shift(); // Keep only last 10
            }

            const processingTime = Date.now() - startTime;
            
            return {
                success: true,
                content: formattedResponse.embeds[0]?.data?.title || 'Market Analysis Complete',
                embeds: formattedResponse.embeds,
                type: 'market_data_optimized',
                latency: processingTime,
                metadata: {
                    ...formattedResponse.metadata,
                    orchestrationStrategy: orchestrationResult.metadata.strategy,
                    dataPoints: orchestrationResult.metadata.dataPoints
                }
            };

        } catch (error) {
            logger.error('Market data query processing failed', { 
                error: error.message, 
                query, 
                channelId 
            });
            
            // Return error response
            return {
                success: false,
                content: `Failed to process market data query: ${error.message}`,
                type: 'error',
                latency: Date.now() - startTime
            };
        }
    }

    /**
     * Process AI query with improved expand handling (LEGACY - kept for fallback)
     * @param {string} query - User query
     * @param {string} channelId - Discord channel ID
     * @param {string} messageId - Discord message ID (the user's message)
     * @param {Object} context - Request context
     * @param {Object} chatContext - Chat analysis context
     * @returns {Object} - AI response result
     */
// Replace your processQuery method in AIProcessor.js with this:

// Replace your processQuery method in AIProcessor.js with this simplified version
// since MessageHandler now handles expand requests completely

    async processQuery(query, channelId, messageId, context = {}, chatContext = {}) {
        const startTime = Date.now();
        const queryId = `query_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        // Enhanced AI processing logging
        logger.info('🤖 AI Query Processing Started', {
            queryId,
            query: query.substring(0, 100) + (query.length > 100 ? '...' : ''),
            channelId,
            messageId,
            contextKeys: Object.keys(context),
            chatContextKeys: Object.keys(chatContext),
            timestamp: new Date().toISOString()
        });

        // MongoDB logging
        if (this.aiLoggingService) {
            await this.aiLoggingService.logQueryStart({
                queryId,
                query,
                channelId,
                messageId,
                context,
                chatContext
            });
        }

        try {
            // Test 1: Bypass all complex logic and test model directly
            if (query.toLowerCase().includes('test model')) {
                logger.info('🧪 Testing Model Directly', { queryId });
                const testResponse = await this.model.invoke([
                    new SystemMessage("You are a helpful assistant."),
                    new HumanMessage("Say 'Hello, I am working correctly!'")
                ]);

                logger.info('✅ Direct Model Test Result', {
                    queryId,
                    responseContent: testResponse.content?.substring(0, 100),
                    responseLength: testResponse.content?.length || 0
                });

                return {
                    success: true,
                    content: testResponse.content || 'No content returned',
                    type: 'test',
                    latency: Date.now() - startTime
                };
            }

            // Test 2: Simple query without tools or enhanced context
            if (query.toLowerCase().includes('simple test')) {
                logger.info('🔧 Testing Simple Query', { queryId });

                const prompt = `Analyze AAPL stock briefly.`;
                const response = await this.model.invoke([
                    new SystemMessage(this.getSystemMessage(channelId)),
                    new HumanMessage(prompt)
                ]);

                logger.info('✅ Simple Query Result', {
                    queryId,
                    responseContent: response.content?.substring(0, 200),
                    responseLength: response.content?.length || 0
                });

                return {
                    success: true,
                    content: response.content || 'No content returned',
                    type: 'brief',
                    latency: Date.now() - startTime
                };
            }

            // Original complex logic with enhanced logging
            logger.info('🔄 Processing Complex Query', { queryId });

            // Build enhanced context using ContextManager
            let enhancedContext = context;
            if (this.contextManager) {
                logger.info('📊 Building Enhanced Context', { queryId });
                enhancedContext = await this.contextManager.buildEnhancedContext(query, channelId, context);
                logger.info('Enhanced Context Built', {
                    queryId,
                    hasConversational: !!enhancedContext.conversational,
                    hasPredictive: !!enhancedContext.predictive,
                    hasTemporal: !!enhancedContext.temporal
                });
            }

            // Check cache
            const cacheKey = this.cacheManager?.generateKey(query, channelId, enhancedContext) ||
                `${channelId}:${query.substring(0, 50)}`;

            if (this.cacheManager) {
                const cached = await this.cacheManager.get(cacheKey);
                if (cached) {
                    logger.info('💾 Cache Hit - Returning Cached Result', {
                        queryId,
                        cacheKey: cacheKey.substring(0, 50),
                        cachedType: cached.type
                    });
                    return { ...cached, fromCache: true, latency: Date.now() - startTime };
                }
            }

            // Determine response type
            const responseType = this.contextManager ?
                this.determineResponseTypeWithContext(query, enhancedContext) :
                this.determineResponseType(query, enhancedContext);

            logger.info('📋 Response Type Determined', {
                queryId,
                responseType,
                contextEnhanced: !!this.contextManager
            });

            // Build prompt
            const basePrompt = this.buildPrompt(query, responseType, enhancedContext, chatContext);
            logger.info('📝 Base Prompt Built', {
                queryId,
                promptLength: basePrompt.length,
                promptPreview: basePrompt.substring(0, 200) + '...'
            });

            const enhancedPrompt = this.contextManager ?
                this.contextManager.generateContextualPromptEnhancement(basePrompt, enhancedContext) :
                basePrompt;

            logger.info('🔧 Enhanced Prompt Generated', {
                queryId,
                enhancedLength: enhancedPrompt.length,
                enhancementAdded: enhancedPrompt.length > basePrompt.length,
                enhancementSize: enhancedPrompt.length - basePrompt.length
            });

            // Prepare messages
            const model = this.modelWithTools || this.model;
            const messages = [
                new SystemMessage(this.getSystemMessageWithContext(channelId, enhancedContext)),
                new HumanMessage(enhancedPrompt)
            ];

            logger.info('📨 Messages Prepared for LLM', {
                queryId,
                systemMessageLength: messages[0].content.length,
                humanMessageLength: messages[1].content.length,
                usingModelWithTools: !!this.modelWithTools,
                availableTools: this.tools?.length || 0,
                toolNames: this.tools?.map(t => t.name) || []
            });

            // Execute with tools
            logger.info('⚡ Executing Query with Tools', { queryId });
            const result = await this.executeQueryWithTools(
                messages,
                channelId,
                startTime,
                responseType,
                query,
                enhancedContext,
                chatContext,
                queryId
            );

            logger.info('✅ Query Execution Completed', {
                queryId,
                success: result.success,
                contentLength: result.content?.length || 0,
                resultType: result.type,
                toolsUsed: result.toolsUsed || [],
                toolHops: result.toolHops || 0,
                latency: result.latency
            });

            // Generate expansion if needed
            if (responseType !== 'brief' && result.success && result.content && result.content.length < 400 && query && messageId) {
                logger.info('🔄 Generating Expansion', { queryId });
                try {
                    const expandedContent = await this.generateExpansion(query, enhancedContext, chatContext);
                    logger.info('Expansion Generation Result', {
                        queryId,
                        expansionGenerated: !!expandedContent,
                        expansionLength: expandedContent?.length || 0
                    });

                    if (expandedContent && expandedContent.length > result.content.length * 1.5) {
                        result.hasExpansion = true;
                        result.expansionData = {
                            content: expandedContent,
                            timestamp: Date.now(),
                            originalQuery: query,
                            channelId,
                            ticker: this.extractTicker(query),
                            contextEnhanced: true
                        };
                        logger.info('✅ Expansion Data Added to Result', { queryId });
                    }
                } catch (expandError) {
                    logger.error('❌ Expansion Generation Failed', {
                        queryId,
                        error: expandError.message
                    });
                }
            }

            // Cache successful results
            if (result.success && this.cacheManager) {
                this.cacheManager.set(cacheKey, result);
                logger.info('💾 Result Cached', {
                    queryId,
                    cacheKey: cacheKey.substring(0, 50)
                });
            }

            logger.info('🎯 Final Query Result', {
                queryId,
                success: result.success,
                contentLength: result.content?.length || 0,
                hasExpansion: result.hasExpansion,
                latency: result.latency,
                toolsUsed: result.toolsUsed || [],
                toolHops: result.toolHops || 0
            });

            return result;

        } catch (error) {
            logger.error('❌ AI Query Processing Failed', {
                queryId,
                error: error.message,
                stack: error.stack,
                query: query.substring(0, 100),
                channelId
            });

            return {
                success: false,
                error: "Couldn't process that right now, try again! 🤖",
                latency: Date.now() - startTime,
            };
        }
    }
// New method for context-aware response type determination
    determineResponseTypeWithContext(query, enhancedContext) {
        // Safety check for enhanced context structure
        const conversational = enhancedContext.conversational || {};
        const predictive = enhancedContext.predictive || {};
        const temporal = enhancedContext.temporal || {};

        // Force detailed for expansion requests
        if (conversational.needsExpansion) {
            logger.debug('Response type: detailed (expansion requested)');
            return 'detailed';
        }

        // Brief for follow-ups if context is clear
        if (conversational.isFollowUp && conversational.ongoingTopics?.length > 0) {
            logger.debug('Response type: brief (follow-up with context)');
            return 'detailed';
        }

        // Detailed during low activity periods for better engagement
        if (temporal.responseUrgency === 'low' && conversational.activityLevel === 'low') {
            logger.debug('Response type: detailed (low activity, provide detail)');
            return 'detailed';
        }

        // Brief during high activity to keep pace
        if (conversational.activityLevel === 'high' && !conversational.isQuestion) {
            logger.debug('Response type: brief (high activity)');
            return 'brief';
        }

        // Use predictive context for optimal length
        if (predictive.optimalResponseLength === 'detailed') {
            logger.debug('Response type: detailed (predicted optimal)');
            return 'detailed';
        }

        // Default to original logic
        return this.determineResponseType(query, enhancedContext);
    }

// Enhanced system message with context
    getSystemMessageWithContext(channelId, enhancedContext) {
        const baseMessage = this.getSystemMessage(channelId);

        // Safety check for enhanced context structure
        const conversational = enhancedContext.conversational || {};
        const temporal = enhancedContext.temporal || {};
        const relational = enhancedContext.relational || {};

        let contextAddition = '';

        // Add conversational context
        if (conversational.activeTickers?.length > 0) {
            contextAddition += `\n\nCURRENT DISCUSSION: ${conversational.activeTickers.join(', ')}`;
        }

        if (conversational.currentSentiment && conversational.currentSentiment !== 'neutral') {
            contextAddition += `\nCHANNEL SENTIMENT: ${conversational.currentSentiment}`;
        }

        // Add temporal context
        if (temporal.marketSession) {
            contextAddition += `\nMARKET STATUS: ${temporal.marketSession}`;
            if (temporal.timeToMarketEvent) {
                contextAddition += ` (${temporal.timeToMarketEvent})`;
            }
        }

        // Add behavioral hints
        if (conversational.isFollowUp) {
            contextAddition += `\n\nCONTEXT HINT: This is a follow-up question - reference the ongoing discussion naturally.`;
        }

        if (conversational.hasReferences) {
            contextAddition += `\nCONTEXT HINT: Query contains references to previous topics - connect them appropriately.`;
        }

        if (conversational.hasComparison) {
            contextAddition += `\nCONTEXT HINT: User is comparing options - provide balanced perspective.`;
        }

        // Add conversation depth context
        if (conversational.conversationDepth > 5) {
            contextAddition += `\nCONTEXT HINT: This is an in-depth conversation - user is engaged and wants detailed discussion.`;
        }

        return baseMessage + contextAddition;
    }

    /**
     * Extract ticker symbol from query
     * @param {string} query - User query
     * @returns {string|null} - Extracted ticker or null
     */
    extractTicker(query) {
        const tickerMatch = query.match(/\$?([A-Z]{2,5})\b/);
        return tickerMatch ? tickerMatch[1] : null;
    }
    /**
     * Handle expand requests with improved context tracking
     * @param {string} channelId - Discord channel ID
     * @param {string} currentMessageId - Current user message ID
     * @param {number} startTime - Start time for latency calculation
     * @param {string} query - Original query
     * @returns {Object} - AI response result
     */
    async handleExpandRequest(channelId, currentMessageId, startTime, query) {
        logger.info('Handling expand request', { channelId, currentMessageId });

        // Method 1: Look for most recent expandable content in this channel
        const recentExpandable = this.findMostRecentExpandable(channelId);
        if (recentExpandable) {
            logger.info('Found recent expandable content', {
                messageId: recentExpandable.messageId,
                originalQuery: recentExpandable.originalQuery
            });

            return {
                success: true,
                content: recentExpandable.content,
                type: 'expanded',
                timestamp: new Date().toISOString(),
                latency: Date.now() - startTime,
                expandedFrom: recentExpandable.originalQuery
            };
        }

        // Method 2: Use Discord tools to understand context and expand intelligently
        if (this.discordClient && this.toolsByName['get_chat_history']) {
            logger.info('Using Discord tools for expand context');

            const expandPrompt = `The user said "${query}" and wants me to expand on our recent conversation. I need to:
1. First get the recent chat history to see what we were discussing
2. Identify the main topic or question that needs expansion
3. Provide a comprehensive, detailed response about that topic

Focus on the most recent substantive topic that would benefit from expansion.`;

            const model = this.modelWithTools || this.model;
            const messages = [
                new SystemMessage(this.getSystemMessage(channelId)),
                new HumanMessage(expandPrompt)
            ];

            return await this.executeQueryWithTools(messages, channelId, startTime, 'expanded');
        }

        // Method 3: Fallback - ask for clarification
        logger.warn('No expandable content found and no Discord tools available');
        return {
            success: true,
            content: "I don't see anything recent to expand on. Could you be more specific about what you'd like me to elaborate on? For example, ask about a specific stock, trading concept, or market topic.",
            type: 'clarification',
            timestamp: new Date().toISOString(),
            latency: Date.now() - startTime,
        };
    }

    /**
     * Find the most recent expandable content for a channel
     * @param {string} channelId - Discord channel ID
     * @returns {Object|null} - Most recent expandable content or null
     */
    findMostRecentExpandable(channelId) {
        const channelExpandables = this.channelExpandables.get(channelId) || [];

        // Check expandables from most recent to oldest
        for (let i = channelExpandables.length - 1; i >= 0; i--) {
            const messageId = channelExpandables[i];
            const expandable = this.expandableResponses.get(messageId);

            if (expandable) {
                // Check if it's not too old (within last 10 minutes)
                const age = Date.now() - expandable.timestamp;
                if (age < 600000) { // 10 minutes
                    return {
                        messageId,
                        content: expandable.content,
                        originalQuery: expandable.originalQuery,
                        timestamp: expandable.timestamp
                    };
                }
            }
        }

        return null;
    }

    /**
     * Generate and store expansion content
     * @param {string} query - Original query
     * @param {Object} context - Request context
     * @param {Object} chatContext - Chat analysis context
     * @param {string} channelId - Discord channel ID
     * @param {Object} result - Original result object
     */
    async generateAndStoreExpansion(query, context, chatContext, channelId, result) {
        try {
            const expandedContent = await this.generateExpansion(query, context, chatContext);
            if (expandedContent && expandedContent.length > result.content.length * 1.5) {
                // Store the expansion - we'll get the actual bot message ID from MessageHandler
                const expansionData = {
                    content: expandedContent,
                    timestamp: Date.now(),
                    originalQuery: query,
                    channelId
                };

                // Mark that this result has expansion
                result.hasExpansion = true;
                result.expansionData = expansionData;

                logger.info('Generated expansion content', {
                    queryLength: query.length,
                    originalLength: result.content.length,
                    expandedLength: expandedContent.length
                });
            }
        } catch (expandError) {
            logger.warn('Failed to generate expansion:', expandError);
        }
    }

    /**
     * Store expandable response (called by MessageHandler after bot message is sent)
     * @param {string} botMessageId - Bot's message ID
     * @param {string} channelId - Discord channel ID
     * @param {Object} expansionData - Expansion data
     */
    storeExpandableResponse(botMessageId, channelId, expansionData) {
        // Store the expandable content
        this.expandableResponses.set(botMessageId, expansionData);

        // Track in channel-specific list
        if (!this.channelExpandables.has(channelId)) {
            this.channelExpandables.set(channelId, []);
        }

        const channelList = this.channelExpandables.get(channelId);
        channelList.push(botMessageId);

        // Keep only last 5 expandables per channel
        if (channelList.length > 5) {
            const removedId = channelList.shift();
            this.expandableResponses.delete(removedId);
        }

        logger.info('Stored expandable response', { botMessageId, channelId });
    }

    /**
     * Execute query with tool support and Discord tool auto-injection
     * @param {Array} messages - Messages array
     * @param {string} channelId - Discord channel ID
     * @param {number} startTime - Start time for latency calculation
     * @param {string} responseType - Response type
     * @param {string} query - Original query (optional)
     * @param {Object} context - Request context (optional)
     * @param {Object} chatContext - Chat context (optional)
     * @param {string} queryId - Optional query ID for logging
     * @returns {Object} - AI response result
     */
    async executeQueryWithTools(messages, channelId, startTime, responseType, query = null, context = {}, chatContext = {}, queryId = null) {
        // Enhanced logging for executeQueryWithTools
        logger.info('⚡ Executing Query with Tools - Enhanced Version', {
            queryId,
            channelId,
            startTime,
            responseType,
            query: query?.substring(0, 100) || 'N/A',
            contextKeys: Object.keys(context),
            chatContextKeys: Object.keys(chatContext)
        });

        // Initialize thinking message tracking
        let thinkingMessage = null;
        let thinkingStartTime = Date.now();
        const THINKING_THRESHOLD = 10000; // 10 seconds

        try {
            // Plan optimal tool workflow
            const workflow = this.toolOrchestrator ?
                this.toolOrchestrator.planToolWorkflow(query, context) :
                { tools: [], strategy: 'direct' };

            logger.info('🛠️ Tool workflow planned', {
                queryId,
                strategy: workflow.strategy,
                toolCount: workflow.tools?.length || 0,
                tools: workflow.tools?.map(t => t.name) || []
            });

            // Check if we should send a thinking message
            const elapsedTime = Date.now() - thinkingStartTime;
            if (elapsedTime >= THINKING_THRESHOLD && channelId) {
                const thinkingText = this.generateThinkingText(query, workflow);
                thinkingMessage = await this.sendThinkingMessage(channelId, thinkingText);
                logger.info('💭 Sent thinking message after', elapsedTime, 'ms', { queryId });
            }

            // Execute tool workflow if tools are planned
            let workflowResults = null;
            if (workflow.tools && workflow.tools.length > 0) {
                logger.info('🔧 Executing tool workflow...', { queryId });

                try {
                    workflowResults = await this.toolOrchestrator.executeWorkflow(workflow, channelId, query);
                    logger.info('✅ Tool workflow completed', {
                        queryId,
                        success: workflowResults?.success,
                        resultCount: Object.keys(workflowResults?.results || {}).length
                    });

                    // Build enhanced prompt with tool results
                    if (workflowResults.success && workflowResults.results) {
                        const enhancedPrompt = this.buildPromptWithToolResults(query, workflowResults.results, context);
                        messages[messages.length - 1].content = enhancedPrompt;
                        logger.info('📝 Prompt enhanced with tool results', { queryId });
                    }
                } catch (toolError) {
                    logger.warn('⚠️ Tool workflow failed, continuing without tools', {
                        queryId,
                        error: toolError.message
                    });
                }
            }

            // Execute the AI model with tool-calling loop
            logger.info('🤖 Calling AI model...', { queryId });
            const model = this.modelWithTools || this.model;
            let response = await model.invoke(messages);

            logger.info('📤 Initial AI response', {
                queryId,
                hasContent: !!response?.content,
                contentLength: response?.content?.length || 0,
                hasToolCalls: !!response?.tool_calls?.length,
                toolCallCount: response?.tool_calls?.length || 0
            });

            // Handle tool calling loop (if model requests tools)
            const MAX_TOOL_HOPS = 3;
            let hop = 0;
            let totalToolCalls = 0;
            let successfulToolCalls = 0;
            let failedToolCalls = 0;

            logger.info('🔄 Starting Tool Calling Loop', {
                queryId,
                maxHops: MAX_TOOL_HOPS,
                hasInitialToolCalls: !!response?.tool_calls?.length,
                initialToolCallCount: response?.tool_calls?.length || 0
            });

            while (response?.tool_calls?.length && hop < MAX_TOOL_HOPS) {
                const toolCalls = response.tool_calls;
                totalToolCalls += toolCalls.length;
                
                logger.info(`🔄 Tool Calls Requested (Hop ${hop + 1}/${MAX_TOOL_HOPS})`, {
                    queryId,
                    hop: hop + 1,
                    maxHops: MAX_TOOL_HOPS,
                    toolCallCount: toolCalls.length,
                    totalToolCalls,
                    tools: toolCalls.map(t => ({ 
                        id: t.id, 
                        name: t.name,
                        args: t.args ? JSON.stringify(t.args).substring(0, 200) : 'no args'
                    }))
                });

                const toolMessages = [];

                for (const tc of toolCalls) {
                    const toolName = tc.name;
                    const tool = this.toolsByName?.[toolName];

                    logger.info(`🛠️ Processing Tool Call`, {
                        queryId,
                        hop: hop + 1,
                        toolCallId: tc.id,
                        toolName,
                        toolFound: !!tool,
                        toolType: tool?.constructor?.name || 'unknown',
                        args: tc.args ? JSON.stringify(tc.args).substring(0, 300) : 'no args'
                    });

                    // Note: Progress updates are handled by MessageHandler for rich formatting
                    // We'll let the MessageHandler handle all message updates

                    // Normalize args
                    let args = {};
                    try {
                        args = typeof tc.args === "string" ? (tc.args ? JSON.parse(tc.args) : {}) : (tc.args || {});
                        logger.info(`✅ Tool Args Parsed Successfully`, {
                            queryId,
                            toolName,
                            argsKeys: Object.keys(args),
                            argsSize: JSON.stringify(args).length
                        });
                    } catch (e) {
                        logger.warn("⚠️ Failed to Parse Tool Args", {
                            queryId,
                            toolName,
                            error: e.message,
                            rawArgs: tc.args
                        });
                        args = { _raw: tc.args };
                    }

                    // Auto-inject channelId for Discord tools
                    if (this.isDiscordTool(toolName) && !args.channelId && channelId) {
                        args.channelId = channelId;
                        logger.info(`🔧 Auto-injected channelId for Discord Tool`, {
                            queryId,
                            toolName,
                            channelId
                        });
                    }

                    // Execute tool
                    let payload;
                    let ok = true;
                    let executionTime = 0;
                    
                    try {
                        if (!tool) {
                            ok = false;
                            failedToolCalls++;
                            payload = { error: `unknown_tool`, detail: `Tool '${toolName}' is not registered` };
                            logger.warn(`❌ Unknown Tool Requested`, {
                                queryId,
                                toolName,
                                availableTools: Object.keys(this.toolsByName || {}),
                                hop: hop + 1
                            });
                        } else {
                            logger.info(`🛠️ Executing Tool: ${toolName}`, {
                                queryId,
                                toolName,
                                hop: hop + 1,
                                args: JSON.stringify(args).substring(0, 200),
                                toolType: tool.constructor?.name || 'unknown'
                            });
                            
                            const toolStartTime = Date.now();
                            const out = await tool.func(args);
                            executionTime = Date.now() - toolStartTime;
                            
                            if (out && typeof out === 'object' && out.error) {
                                ok = false;
                                failedToolCalls++;
                                logger.warn(`⚠️ Tool Returned Error`, {
                                    queryId,
                                    toolName,
                                    error: out.error,
                                    executionTime: `${executionTime}ms`,
                                    hop: hop + 1
                                });
                            } else {
                                successfulToolCalls++;
                                logger.info(`✅ Tool Execution Successful`, {
                                    queryId,
                                    toolName,
                                    executionTime: `${executionTime}ms`,
                                    outputType: typeof out,
                                    outputLength: typeof out === 'string' ? out.length : JSON.stringify(out).length,
                                    hop: hop + 1
                                });
                            }
                            
                            payload = (typeof out === "string") ? out : JSON.stringify(out);
                        }
                    } catch (err) {
                        ok = false;
                        failedToolCalls++;
                        executionTime = Date.now() - toolStartTime;
                        payload = JSON.stringify({ error: "tool_error", message: err?.message || "unknown" });
                        logger.error(`❌ Tool Execution Failed`, {
                            queryId,
                            toolName,
                            error: err.message,
                            stack: err.stack,
                            executionTime: `${executionTime}ms`,
                            hop: hop + 1
                        });
                    }

                    // MongoDB logging for tool execution
                    if (this.aiLoggingService) {
                        await this.aiLoggingService.logToolExecution({
                            queryId,
                            workflowId: null, // Will be set if available
                            toolName,
                            toolType: tool?.constructor?.name || 'unknown',
                            args: JSON.stringify(args).substring(0, 500),
                            executionTime,
                            success: ok,
                            resultSize: typeof payload === 'string' ? payload.length : JSON.stringify(payload).length,
                            error: ok ? null : payload
                        });
                    }

                    // Create tool message
                    const content = typeof payload === "string" ? payload : JSON.stringify(payload);
                    toolMessages.push(
                        new ToolMessage({
                            tool_call_id: tc.id,
                            name: toolName,
                            content
                        })
                    );

                    logger.info(`📤 Tool Result Prepared`, {
                        queryId,
                        toolName,
                        toolCallId: tc.id,
                        success: ok,
                        resultSize: content.length,
                        executionTime: `${executionTime}ms`,
                        hop: hop + 1
                    });
                }

                // Add assistant message (with tool_calls) and tool results, then call AI again
                messages.push(response, ...toolMessages);
                logger.info(`🔄 Calling AI Again with Tool Results (Hop ${hop + 1})`, {
                    queryId,
                    hop: hop + 1,
                    maxHops: MAX_TOOL_HOPS,
                    messagesAdded: toolMessages.length + 1,
                    totalMessages: messages.length
                });
                
                response = await model.invoke(messages);

                logger.info(`📤 AI Response After Tools (Hop ${hop + 1})`, {
                    queryId,
                    hop: hop + 1,
                    hasContent: !!response?.content,
                    contentLength: response?.content?.length || 0,
                    hasMoreToolCalls: !!response?.tool_calls?.length,
                    toolCallCount: response?.tool_calls?.length || 0,
                    totalToolCalls,
                    successfulToolCalls,
                    failedToolCalls
                });

                hop += 1;
            }

            if (response?.tool_calls?.length) {
                logger.warn("⚠️ Tool Loop Ended with Pending Tool Calls", {
                    queryId,
                    pendingToolCalls: response.tool_calls.map(t => ({ id: t.id, name: t.name })),
                    maxHopsReached: hop >= MAX_TOOL_HOPS,
                    totalToolCalls,
                    successfulToolCalls,
                    failedToolCalls
                });
            }

            logger.info(`✅ Tool Calling Loop Complete`, {
                queryId,
                totalHops: hop,
                maxHops: MAX_TOOL_HOPS,
                totalToolCalls,
                successfulToolCalls,
                failedToolCalls,
                successRate: totalToolCalls > 0 ? `${((successfulToolCalls / totalToolCalls) * 100).toFixed(1)}%` : 'N/A'
            });

            // MongoDB logging for tool calling loop completion
            if (this.aiLoggingService) {
                await this.aiLoggingService.logToolCallingLoop({
                    queryId,
                    hop,
                    maxHops: MAX_TOOL_HOPS,
                    toolCallCount: response?.tool_calls?.length || 0,
                    totalToolCalls,
                    successfulToolCalls,
                    failedToolCalls
                });
            }

            // Build final result
            const result = {
                success: true,
                content: response?.content || '',
                timestamp: new Date().toISOString(),
                type: responseType,
                hasExpansion: false,
                latency: Date.now() - startTime,
                toolsUsed: workflowResults?.tools?.map(t => t.name) || [],
                toolHops: hop
            };

            // Log comprehensive AI processing summary
            this.logAIProcessingSummary(
                queryId, 
                result, 
                startTime, 
                totalToolCalls, 
                successfulToolCalls, 
                failedToolCalls, 
                hop
            );

            // Note: Final response will be handled by MessageHandler with rich embeds
            // We don't need to send it here as the MessageHandler will replace the thinking message

            logger.info('🎯 Final executeQueryWithTools result', {
                queryId,
                success: result.success,
                contentLength: result.content?.length || 0,
                type: result.type,
                toolsUsed: result.toolsUsed,
                toolHops: result.toolHops,
                latency: result.latency
            });

            return result;

        } catch (error) {
            logger.error('❌ executeQueryWithTools failed', {
                queryId,
                error: error.message,
                stack: error.stack
            });
            return {
                success: false,
                error: error.message,
                content: '',
                timestamp: new Date().toISOString(),
                type: responseType,
                latency: Date.now() - startTime
            };
        }
    }

// ALSO ADD this helper method if you don't have it:
    // REPLACE your buildPromptWithToolResults method in AIProcessor.js with this improved version:

    buildPromptWithToolResults(query, toolResults, context) {
        logger.info('📝 Building prompt with tool results', {
            queryId: query.substring(0, 10),
            toolResultKeys: Object.keys(toolResults)
        });
        logger.debug('🔍 Raw tool results', {
            queryId: query.substring(0, 10),
            toolResults: JSON.stringify(toolResults, null, 2)
        });

        let enhancedPrompt = `User Query: ${query}\n\n`;

        // Handle chat history for expand requests
        if (toolResults.get_chat_history && query.toLowerCase().includes('expand')) {
            logger.info('📖 Processing chat history for expand request', { queryId: query.substring(0, 10) });

            const chatHistory = toolResults.get_chat_history;
            logger.debug('Chat history received', {
                queryId: query.substring(0, 10),
                chatHistory: chatHistory
            });

            // Format chat history for AI understanding
            let formattedHistory = '';

            if (Array.isArray(chatHistory) && chatHistory.length > 0) {
                formattedHistory = 'RECENT CONVERSATION:\n';
                chatHistory.forEach((msg, index) => {
                    const time = new Date(msg.timestamp || msg.createdAt || Date.now()).toLocaleTimeString();
                    const author = msg.author?.username || msg.author || 'Unknown';
                    const content = msg.content || msg.message || '';

                    formattedHistory += `[${time}] ${author}: ${content}\n`;
                });
            } else if (typeof chatHistory === 'object' && chatHistory.messages) {
                formattedHistory = 'RECENT CONVERSATION:\n';
                chatHistory.messages.forEach((msg, index) => {
                    const time = new Date(msg.timestamp || msg.createdAt || Date.now()).toLocaleTimeString();
                    const author = msg.author?.username || msg.author || 'Unknown';
                    const content = msg.content || msg.message || '';

                    formattedHistory += `[${time}] ${author}: ${content}\n`;
                });
            } else if (typeof chatHistory === 'string') {
                formattedHistory = `RECENT CONVERSATION:\n${chatHistory}`;
            } else {
                formattedHistory = `RECENT CONVERSATION:\n${JSON.stringify(chatHistory, null, 2)}`;
            }

            logger.debug('📖 Formatted chat history', {
                queryId: query.substring(0, 10),
                formattedHistory: formattedHistory
            });

            enhancedPrompt = `The user said "${query}" which means they want detailed expansion on our recent conversation.

${formattedHistory}

TASK: Look at the recent conversation above and provide a comprehensive, detailed analysis of the main topic being discussed. If there was discussion about a specific stock (like AAPL), provide deep technical analysis, fundamentals, market context, and trading insights. If there was discussion about market trends, expand with detailed analysis and context.

Do NOT say there's nothing to expand on - analyze the conversation and provide detailed insights about the main topic discussed.`;

        } else {
            // Handle other tool results
            if (toolResults.get_price || toolResults.get_comprehensive_data) {
                const priceData = toolResults.get_price || toolResults.get_comprehensive_data?.price;
                enhancedPrompt += `Current Price Data: ${JSON.stringify(priceData, null, 2)}\n\n`;
            }

            if (toolResults.web_search) {
                enhancedPrompt += `Recent News: ${JSON.stringify(toolResults.web_search, null, 2)}\n\n`;
            }

            // Add any other tool results
            Object.entries(toolResults).forEach(([toolName, result]) => {
                if (!['get_price', 'get_comprehensive_data', 'web_search', 'get_chat_history'].includes(toolName)) {
                    enhancedPrompt += `${toolName} Data: ${JSON.stringify(result, null, 2)}\n\n`;
                }
            });

            enhancedPrompt += `\nProvide a comprehensive response using this data. Be conversational and helpful.`;
        }

        logger.debug('📝 Final enhanced prompt length', {
            queryId: query.substring(0, 10),
            enhancedPromptLength: enhancedPrompt.length
        });
        logger.debug('📝 Enhanced prompt preview', {
            queryId: query.substring(0, 10),
            enhancedPromptPreview: enhancedPrompt.substring(0, 500) + '...'
        });

        return enhancedPrompt;
    }
// Add helper method:
    /**
     * Check if a tool is a Discord tool that needs channelId injection
     * @param {string} toolName - Tool name
     * @returns {boolean} - True if Discord tool
     */
    isDiscordTool(toolName) {
        const discordTools = ['get_chat_history', 'get_channel_context', 'get_user_activity', 'get_channel_stats'];
        return discordTools.includes(toolName);
    }

    /**
     * Determine response type based on query and context
     * @param {string} query - User query
     * @param {Object} context - Request context
     * @returns {string} - Response type
     */
    determineResponseType(query, context) {
        // Force detailed for slash commands
        if (context.forceDetailed || context.command) {
            return 'detailed';
        }

        // Check for explicit detail requests
        const detailKeywords = ['detailed', 'comprehensive', 'deep dive', 'thorough', 'complete'];
        if (detailKeywords.some((keyword) => query.toLowerCase().includes(keyword))) {
            return 'detailed';
        }

        // Default to brief for natural conversation
        return 'brief';
    }

    /**
     * Build AI prompt based on query type and context
     * @param {string} query - User query
     * @param {string} responseType - Type of response (brief/detailed)
     * @param {Object} context - Request context
     * @param {Object} chatContext - Chat analysis context
     * @returns {string} - Formatted prompt
     */
    buildPrompt(query, responseType, context, chatContext) {
        const templateData = {
            query,
            context,
            chatContext: JSON.stringify(chatContext),
            tickers: chatContext.tickers?.join(', ') || 'None',
            sentiment: chatContext.overallSentiment || 'neutral',
            activityLevel: chatContext.activityLevel || 'low',
        };

        if (responseType === 'brief') {
            return this.promptTemplates.getBriefPrompt(templateData);
        } else {
            return this.promptTemplates.getDetailedPrompt(templateData);
        }
    }

    /**
     * Generate expanded content for brief responses
     * @param {string} query - Original query
     * @param {Object} context - Request context
     * @param {Object} chatContext - Chat analysis context
     * @returns {string|null} - Expanded content or null
     */
    async generateExpansion(query, context, chatContext) {
        try {
            const expandPrompt = this.promptTemplates.getExpansionPrompt({
                query,
                context: JSON.stringify(context),
                chatContext: JSON.stringify(chatContext),
            });

            const response = await this.model.invoke([
                new SystemMessage(this.getSystemMessage()),
                new HumanMessage(expandPrompt),
            ]);
            return response.content;
        } catch (error) {
            logger.warn('Failed to generate expansion:', error);
            return null;
        }
    }

    /**
     * Generate periodic market insights
     * @param {Object} chatContext - Recent chat context
     * @returns {Object|null} - Insight or null
     */
    async generatePeriodicInsight(chatContext) {
        try {
            // Only generate if there's interesting activity
            if (chatContext.tickers.length === 0 && chatContext.sentiments.length === 0) {
                return null;
            }

            const prompt = this.promptTemplates.getPeriodicInsightPrompt({
                chatContext: JSON.stringify(chatContext),
                tickers: chatContext.tickers.join(', '),
                sentiment: chatContext.overallSentiment,
                activityLevel: chatContext.activityLevel,
            });

            const response = await this.model.invoke([new SystemMessage(this.getSystemMessage()), new HumanMessage(prompt)]);

            // Filter out generic responses
            if (
                response.content.length < 50 ||
                response.content.toLowerCase().includes('not much') ||
                response.content.toLowerCase().includes('nothing specific')
            ) {
                return null;
            }

            return {
                content: response.content,
                type: 'insight',
                timestamp: new Date().toISOString(),
            };
        } catch (error) {
            logger.warn('Failed to generate periodic insight:', error);
            return null;
        }
    }

    /**
     * Format chat history for AI analysis
     * @param {Array} messages - Array of messages
     * @param {string} channelName - Channel name
     * @returns {string} - Formatted chat history
     */

    /**
     * Start cleanup timer for expandable responses
     */
    startCleanupTimer() {
        setInterval(() => {
            this.cleanupExpandableResponses();
        }, 60000); // Every minute
    }

    /**
     * Cleanup old expandable responses
     */
    cleanupExpandableResponses() {
        const ttl = config.getChatConfig?.()?.expandableResponseTTL || 300000;
        const now = Date.now();
        let cleaned = 0;

        if (this.expandableResponses) {
            for (const [messageId, data] of this.expandableResponses.entries()) {
                if (now - data.timestamp > ttl) {
                    this.expandableResponses.delete(messageId);
                    cleaned++;
                }
            }
        }

        // Clean ContextManager if available
        if (this.contextManager && typeof this.contextManager.cleanup === 'function') {
            this.contextManager.cleanup();
        }

        // Also clean channel expandables
        if (this.channelExpandables) {
            for (const [channelId, messageIds] of this.channelExpandables.entries()) {
                const validIds = messageIds.filter(id => this.expandableResponses?.has(id));
                if (validIds.length !== messageIds.length) {
                    this.channelExpandables.set(channelId, validIds);
                }
            }
        }

        if (cleaned > 0) {
            logger.debug('Cleaned up expandable responses', {
                cleaned,
                remaining: this.expandableResponses?.size || 0,
            });
        }
    }

    /**
     * Get AI processor statistics
     * @returns {Object} - Statistics
     */
    getStats() {
        const baseStats = {
            expandableResponses: this.expandableResponses?.size || 0,
            channelExpandables: this.channelExpandables?.size || 0,
            totalTools: this.tools?.length || 0,
            toolTypes: {
                market: this.tools?.filter(t => t.name.includes('get_price') || t.name.includes('get_change')).length || 0,
                discord: this.tools?.filter(t => t.name.includes('get_chat') || t.name.includes('get_channel')).length || 0,
                web: this.tools?.filter(t => t.name.includes('web_search')).length || 0
            },
            modelConfig: {
                name: this.aiConfig?.modelName || 'unknown',
                maxTokens: this.aiConfig?.maxOutputTokens || 0,
                temperature: this.aiConfig?.temperature || 0,
            },
        };

        // Add ContextManager stats if available
        if (this.contextManager) {
            baseStats.contextManager = this.contextManager.getStats();
        }

        return baseStats;
    }



    /**
     * Test AI model connection
     * @returns {boolean} - True if connected
     */
    async testConnection() {
        try {
            const testResponse = await this.model.invoke([
                new SystemMessage(this.getSystemMessage()),
                new HumanMessage('Respond with "OK" if you can receive this message.'),
            ]);
            return (testResponse.content || '').toLowerCase().includes('ok');
        } catch (error) {
            logger.error('AI model connection test failed:', error);
            return false;
        }
    }

    /**
     * Update model configuration
     * @param {Object} newConfig - New configuration
     */
    updateConfig(newConfig) {
        this.aiConfig = { ...this.aiConfig, ...newConfig };
        this.model = this.initializeModel();
        // Re-bind tools if present
        if (this.tools?.length) {
            this.modelWithTools = this.model.bindTools(this.tools);
        } else {
            this.modelWithTools = this.model;
        }
        logger.info('AI model configuration updated', newConfig);
    }

    /**
     * Execute query with enhanced context, proactive tool workflow, and tool-calling loop
     * @param {Array} messages - [SystemMessage, HumanMessage, ...]
     * @param {string} channelId
     * @param {number} startTime
     * @param {string} responseType - 'brief' | 'detailed' | 'expanded' etc.
     * @param {string} query
     * @param {Object} enhancedContext
     * @param {Object} chatContext
     * @returns {Promise<Object>}
     */
    async executeQueryWithEnhancedContext(messages, channelId, startTime, responseType, query = null, enhancedContext = {}, chatContext = {}) {
        // This is essentially the same as executeQueryWithTools but with enhanced context logging
        const model = this.modelWithTools || this.model;
        let response = await model.invoke(messages);

        const MAX_TOOL_HOPS = 3;
        let hop = 0;

        while (response?.tool_calls?.length && hop < MAX_TOOL_HOPS) {
            const toolCalls = response.tool_calls;
            logger.info("Tool calls requested by model", {
                hop,
                count: toolCalls.length,
                tools: toolCalls.map(t => ({ id: t.id, name: t.name })),
                channelId,
                contextEnhanced: !!enhancedContext.conversational
            });

            const toolMessages = [];

            for (const tc of toolCalls) {
                const toolName = tc.name;
                const tool = this.toolsByName?.[toolName];

                // Normalize args
                let args = {};
                try {
                    args = typeof tc.args === "string" ? (tc.args ? JSON.parse(tc.args) : {}) : (tc.args || {});
                } catch (e) {
                    logger.warn("Failed to parse tool args; passing raw string", { toolName, err: e?.message, raw: tc.args });
                    args = { _raw: tc.args };
                }

                // Auto-inject channelId for Discord tools if not present
                if (this.isDiscordTool(toolName) && !args.channelId && channelId) {
                    args.channelId = channelId;
                    logger.info("Auto-injected channelId for Discord tool", { toolName, channelId });
                }

                // Execute tool
                let payload;
                let ok = true;
                try {
                    if (!tool) {
                        ok = false;
                        payload = { error: `unknown_tool`, detail: `Tool '${toolName}' is not registered` };
                        logger.warn("Model requested unknown tool", { toolName, available: Object.keys(this.toolsByName || {}) });
                    } else {
                        const out = await tool.func(args);
                        payload = (typeof out === "string") ? out : JSON.stringify(out);
                    }
                } catch (err) {
                    ok = false;
                    payload = JSON.stringify({ error: "tool_error", message: err?.message || "unknown" });
                    logger.warn("Tool execution failed", { toolName, err: err?.message });
                }

                // Guarantee string content for ToolMessage
                const content = typeof payload === "string" ? payload : JSON.stringify(payload);

                toolMessages.push(
                    new ToolMessage({
                        tool_call_id: tc.id,
                        name: toolName,
                        content
                    })
                );

                logger.info("Tool result prepared", {
                    toolName,
                    ok,
                    bytes: content.length,
                });
            }

            // Append assistant (with tool_calls) and all ToolMessages, then ask model again
            messages.push(response, ...toolMessages);
            response = await model.invoke(messages);
            hop += 1;
        }

        if (response?.tool_calls?.length) {
            logger.warn("Tool loop ended with pending tool calls; emitting final response anyway", {
                pending: response.tool_calls.map(t => ({ id: t.id, name: t.name }))
            });
        }

        const result = {
            success: true,
            content: response.content,
            timestamp: new Date().toISOString(),
            type: responseType,
            hasExpansion: false,
            latency: Date.now() - startTime,
            contextEnhanced: !!enhancedContext.conversational
        };

        return result;
    }


    /**
     * Get system message for model context with Discord tools info
     * @param {string} channelId - Current channel ID for context
     * @returns {string} - System message
     */
    getSystemMessage(channelId = null) {
        const discordToolsInfo = this.discordClient ? `

Discord Context Tools:
- get_chat_history: Fetches recent messages from the current channel. Use this when user asks to "expand" or when you need recent conversation context.
- get_channel_context: Gets analyzed trading context (tickers, sentiment, topics) from recent channel activity.
- get_channel_stats: Gets comprehensive channel statistics and trading analysis.
- get_user_activity: Gets recent activity for a specific user in the channel.

IMPORTANT for "expand" requests:
When a user says "expand", "more details", "elaborate", etc., you should:
1. Call get_chat_history to fetch the last 2-3 messages from the conversation
2. Analyze what the user wants expanded based on that context
3. Provide a detailed, comprehensive response about that specific topic

Current channel ID: ${channelId || 'unknown'}` : '';

        return `You are a knowledgeable trading assistant for a Discord community. You provide helpful, educational information about markets, trading, and investing while maintaining a conversational tone appropriate for Discord chat.

Key principles:
- Educational focus over specific recommendations
- Reference chat context when relevant
- Keep responses appropriate for the platform
- Encourage users to do their own research
- Maintain professional but friendly tone

You have access to tools for live market data:
- get_price: fetches current price quote for a symbol.
- get_change: fetches daily percent change vs previous close.
- get_bars: fetches recent daily OHLCV bars for one or more lookbacks.
- get_levels: fetches aggregated support/resistance levels.
- get_comprehensive_data: fetches price snapshot and S/R levels together.
- web_search: searches the web (Tavily) for fresh info; returns summary and top links.${discordToolsInfo}

IMPORTANT: When a user asks about prices, daily change, recent bars, or support/resistance levels, you MUST call the relevant tool first and then synthesize the answer. Do not provide generic responses without calling the tools.

Examples:
- "Get levels for MSTR" → Call get_levels tool for MSTR
- "What's AAPL's price?" → Call get_price tool for AAPL  
- "Show me MSFT bars" → Call get_bars tool for MSFT
- "What's the change for SPY?" → Call get_change tool for SPY
WHEN the user asks for the latest, breaking, "today", or anything time-sensitive or not in your context, call web_search first and then synthesize the answer.
WHEN the user prompts you to expand, you should call get_chat_history to understand what they want expanded, then provide comprehensive details about that topic.

Remember: This is not financial advice and users should always do their own research.`;
    }

    /**
     * Send a thinking/processing message to show the bot is working
     * @param {string} channelId - Discord channel ID
     * @param {string} message - The message to send
     * @param {string} emoji - Emoji to show (default: 🔄)
     * @returns {Promise<Object>} - Discord message object
     */
    async sendThinkingMessage(channelId, message, emoji = '🔄') {
        try {
            if (!this.deps.discordClient) {
                logger.warn('Discord client not available for thinking message');
                return null;
            }

            const channel = await this.deps.discordClient.getClient().channels.fetch(channelId);
            if (!channel) {
                logger.warn(`Channel ${channelId} not found for thinking message`);
                return null;
            }

            const thinkingMsg = await channel.send(`${emoji} **TradeFast is thinking...**\n${message}`);
            logger.debug('Sent thinking message', { channelId, message });
            return thinkingMsg;
        } catch (error) {
            logger.error('Failed to send thinking message', { channelId, error: error.message });
            return null;
        }
    }





    /**
     * Generate appropriate thinking text based on query and workflow
     * @param {string} query - User query
     * @param {Object} workflow - Planned tool workflow
     * @returns {string} - Thinking message text
     */
    generateThinkingText(query, workflow) {
        if (!query) return 'Analyzing your request...';
        
        const lowerQuery = query.toLowerCase();
        
        // Market data specific messages
        if (lowerQuery.includes('level') || lowerQuery.includes('support') || lowerQuery.includes('resistance')) {
            return '📊 Analyzing support and resistance levels...';
        }
        if (lowerQuery.includes('price') || lowerQuery.includes('quote')) {
            return '💰 Fetching current market prices...';
        }
        if (lowerQuery.includes('bar') || lowerQuery.includes('chart')) {
            return '📈 Analyzing price charts and patterns...';
        }
        if (lowerQuery.includes('change') || lowerQuery.includes('change')) {
            return '📊 Calculating price changes and percentages...';
        }
        
        // Trading analysis messages
        if (lowerQuery.includes('analyze') || lowerQuery.includes('analysis')) {
            return '🔍 Performing comprehensive market analysis...';
        }
        if (lowerQuery.includes('trend') || lowerQuery.includes('pattern')) {
            return '📊 Identifying market trends and patterns...';
        }
        if (lowerQuery.includes('compare') || lowerQuery.includes('vs')) {
            return '⚖️ Comparing market data and performance...';
        }
        
        // General messages
        if (workflow.tools && workflow.tools.length > 0) {
            return `🛠️ Using ${workflow.tools.length} tool${workflow.tools.length > 1 ? 's' : ''} to analyze your request...`;
        }
        
        return '🤔 Processing your request...';
    }

    /**
     * Log AI processing statistics and summary
     */
    logAIProcessingSummary(queryId, result, startTime, totalToolCalls, successfulToolCalls, failedToolCalls, toolHops) {
        const processingTime = Date.now() - startTime;
        const toolSuccessRate = totalToolCalls > 0 ? ((successfulToolCalls / totalToolCalls) * 100).toFixed(1) : 'N/A';
        
        logger.info('📊 AI Processing Summary', {
            queryId,
            processingTime: `${processingTime}ms`,
            resultSuccess: result.success,
            resultType: result.type,
            contentLength: result.content?.length || 0,
            hasExpansion: result.hasExpansion || false,
            toolUsage: {
                totalToolCalls,
                successfulToolCalls,
                failedToolCalls,
                successRate: `${toolSuccessRate}%`,
                toolHops,
                toolsUsed: result.toolsUsed || []
            },
            performance: {
                processingTimeMs: processingTime,
                averageToolTime: totalToolCalls > 0 ? `${(processingTime / totalToolCalls).toFixed(1)}ms` : 'N/A'
            }
        });

        // Log detailed tool usage breakdown
        if (result.toolsUsed && result.toolsUsed.length > 0) {
            logger.info('🛠️ Tools Used Breakdown', {
                queryId,
                tools: result.toolsUsed.map(toolName => ({
                    name: toolName,
                    used: true
                })),
                totalToolsAvailable: this.tools?.length || 0,
                toolUtilizationRate: `${((result.toolsUsed.length / (this.tools?.length || 1)) * 100).toFixed(1)}%`
            });
        }

        // Log performance insights
        if (processingTime > 10000) {
            logger.warn('⚠️ Slow Query Processing Detected', {
                queryId,
                processingTime: `${processingTime}ms`,
                threshold: '10s',
                recommendation: 'Consider optimizing tool calls or reducing complexity'
            });
        }

        if (failedToolCalls > 0) {
            logger.warn('⚠️ Tool Failures Detected', {
                queryId,
                failedToolCalls,
                totalToolCalls,
                failureRate: `${((failedToolCalls / totalToolCalls) * 100).toFixed(1)}%`,
                recommendation: 'Review tool implementations and error handling'
            });
        }

        // Log success metrics
        if (result.success && successfulToolCalls > 0) {
            logger.info('✅ Successful Tool-Enhanced Query', {
                queryId,
                toolSuccessRate: `${toolSuccessRate}%`,
                toolHops,
                contentGenerated: result.content?.length > 0,
                quality: this.assessResponseQuality(result)
            });
        }
    }

    /**
     * Assess response quality based on various metrics
     */
    assessResponseQuality(result) {
        let quality = 'unknown';
        
        if (result.content) {
            const contentLength = result.content.length;
            const hasExpansion = result.hasExpansion;
            const toolsUsed = result.toolsUsed?.length || 0;
            
            if (contentLength > 500 && hasExpansion && toolsUsed > 2) {
                quality = 'excellent';
            } else if (contentLength > 200 && toolsUsed > 0) {
                quality = 'good';
            } else if (contentLength > 100) {
                quality = 'adequate';
            } else {
                quality = 'minimal';
            }
        }
        
        return quality;
    }
}

module.exports = AIProcessor;