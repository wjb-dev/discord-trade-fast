// test_ai_logging.js - Test script to demonstrate enhanced AI processing logging
const TradingBot = require('./src/TradingBot');
const logger = require('./src/core/Logger');

async function testAILogging() {
    logger.info('🧪 Starting AI Logging Test');
    
    try {
        // Create a minimal TradingBot instance for testing
        const bot = new TradingBot();
        logger.info('✅ TradingBot instance created for testing');
        
        // Test 1: Simple query without tools
        logger.info('🔍 Test 1: Simple query without tools');
        const simpleResult = await bot.aiProcessor.processQuery(
            'What is the weather like?',
            'test-channel-123',
            'test-message-456',
            { test: true },
            { simple: true }
        );
        
        logger.info('✅ Simple query test completed', {
            success: simpleResult.success,
            contentLength: simpleResult.content?.length || 0,
            type: simpleResult.type
        });
        
        // Test 2: Market data query that should use tools
        logger.info('🔍 Test 2: Market data query with tools');
        const marketResult = await bot.aiProcessor.processQuery(
            'Get the current price and analysis for AAPL stock',
            'test-channel-123',
            'test-message-789',
            { market: true, symbol: 'AAPL' },
            { analysis: true }
        );
        
        logger.info('✅ Market query test completed', {
            success: marketResult.success,
            contentLength: marketResult.content?.length || 0,
            type: marketResult.type,
            toolsUsed: marketResult.toolsUsed || []
        });
        
        // Test 3: Context-aware query
        logger.info('🔍 Test 3: Context-aware query');
        const contextResult = await bot.aiProcessor.processQuery(
            'What have we been discussing about Tesla recently?',
            'test-channel-123',
            'test-message-101',
            { context: true, symbol: 'TSLA' },
            { chatHistory: true }
        );
        
        logger.info('✅ Context query test completed', {
            success: contextResult.success,
            contentLength: contextResult.content?.length || 0,
            type: contextResult.type,
            toolsUsed: contextResult.toolsUsed || []
        });
        
        logger.info('🎉 All AI logging tests completed successfully');
        
    } catch (error) {
        logger.error('❌ AI logging test failed', {
            error: error.message,
            stack: error.stack
        });
    }
}

// Run the test if this file is executed directly
if (require.main === module) {
    testAILogging().catch(error => {
        logger.error('Test execution failed', error);
        process.exit(1);
    });
}

module.exports = { testAILogging };
