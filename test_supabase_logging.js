// test_supabase_logging.js - Test script for Supabase AI logging integration
const SupabaseService = require('./src/core/SupabaseService');
const AILoggingService = require('./src/core/AILoggingService');
const SupabaseConfig = require('./src/config/supabase');
const logger = require('./src/core/Logger');

async function testSupabaseLogging() {
    logger.info('🧪 Starting Supabase AI Logging Test');

    try {
        // Test configuration
        const config = new SupabaseConfig();
        const configSummary = config.getEnvironmentSummary();
        
        logger.info('📋 Supabase Configuration Summary', configSummary);

        if (!configSummary.enabled) {
            logger.warn('⚠️ Supabase logging is disabled. Set ENABLE_SUPABASE_LOGGING=true to enable');
            return;
        }

        // Initialize Supabase service
        const supabaseService = new SupabaseService();
        await supabaseService.testConnection();

        if (!supabaseService.isConnected) {
            logger.error('❌ Failed to connect to Supabase');
            return;
        }

        // Initialize AI logging service
        const aiLoggingService = new AILoggingService(supabaseService);
        logger.info('✅ AI Logging Service initialized with Supabase');

        // Test 1: Log query start
        logger.info('🔍 Test 1: Logging query start');
        await aiLoggingService.logQueryStart({
            queryId: 'test_query_001',
            query: 'What is the current price of AAPL stock?',
            channelId: 'test-channel-123',
            messageId: 'test-message-456',
            context: { test: true, symbol: 'AAPL' },
            chatContext: { previousMessages: 3 }
        });

        // Test 2: Log tool execution
        logger.info('🔍 Test 2: Logging tool execution');
        await aiLoggingService.logToolExecution({
            queryId: 'test_query_001',
            workflowId: 'test_workflow_001',
            toolName: 'get_quote',
            toolType: 'DynamicStructuredTool',
            args: JSON.stringify({ symbol: 'AAPL' }),
            executionTime: 150,
            success: true,
            resultSize: 1024
        });

        // Test 3: Log tool calling loop
        logger.info('🔍 Test 3: Logging tool calling loop');
        await aiLoggingService.logToolCallingLoop({
            queryId: 'test_query_001',
            hop: 1,
            maxHops: 3,
            toolCallCount: 2,
            totalToolCalls: 2,
            successfulToolCalls: 2,
            failedToolCalls: 0
        });

        // Test 4: Log query completion
        logger.info('🔍 Test 4: Logging query completion');
        await aiLoggingService.logQueryCompletion({
            queryId: 'test_query_001',
            success: true,
            resultType: 'market_data',
            contentLength: 2048,
            hasExpansion: false,
            processingTime: 450,
            toolUsage: { toolsUsed: ['get_quote'], totalCalls: 1 },
            toolHops: 1,
            quality: 'high'
        });

        // Test 5: Force flush to see logs in database
        logger.info('🔍 Test 5: Force flushing logs to Supabase');
        await aiLoggingService.forceFlush();

        // Test 6: Get statistics
        logger.info('🔍 Test 6: Retrieving statistics from Supabase');
        const stats = await aiLoggingService.getStatistics('1h');
        logger.info('📊 AI Processing Statistics (1h)', stats);

        // Test 7: Search logs
        logger.info('🔍 Test 7: Searching logs in Supabase');
        const searchResults = await aiLoggingService.searchLogs({
            queryId: 'test_query_001',
            limit: 10
        });
        logger.info('🔍 Search Results', {
            totalResults: searchResults.length,
            types: [...new Set(searchResults.map(log => log.type))]
        });

        // Test 8: Real-time subscription (optional)
        if (configSummary.enableRealtime) {
            logger.info('🔍 Test 8: Testing real-time subscription');
            const subscription = aiLoggingService.subscribeToLogs((payload) => {
                logger.info('📡 Real-time log received', {
                    type: payload.new.type,
                    queryId: payload.new.queryId,
                    timestamp: payload.new.timestamp
                });
            });

            // Wait a bit for real-time updates
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            // Unsubscribe
            if (subscription) {
                subscription.unsubscribe();
                logger.info('📡 Real-time subscription unsubscribed');
            }
        }

        logger.info('🎉 All Supabase AI logging tests completed successfully');

        // Cleanup test data (optional)
        logger.info('🧹 Cleaning up test data...');
        await aiLoggingService.cleanupOldLogs(0); // Remove logs from today

    } catch (error) {
        logger.error('❌ Supabase AI logging test failed', {
            error: error.message,
            stack: error.stack
        });
    }
}

// Run the test if this file is executed directly
if (require.main === module) {
    testSupabaseLogging().catch(error => {
        logger.error('Test execution failed', error);
        process.exit(1);
    });
}

module.exports = { testSupabaseLogging };
