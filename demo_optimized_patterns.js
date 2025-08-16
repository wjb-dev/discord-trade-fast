#!/usr/bin/env node

/**
 * Demonstration Script for Optimized Usage Patterns
 * Shows how the new conversational approach works
 */

const QueryOrchestrator = require('./src/ai/QueryOrchestrator');
const ResponseFormatter = require('./src/ai/ResponseFormatter');

// Mock market data service for demonstration
class MockMarketDataService {
    async getQuote(symbol) {
        return {
            symbol,
            quote: {
                timestamp: new Date().toISOString(),
                ask_exchange: 'V',
                ask_price: 150.25,
                ask_size: 100,
                bid_exchange: 'V',
                bid_price: 150.20,
                bid_size: 200,
                spread: 0.05,
                spread_pct: 0.033,
                mid_price: 150.225
            },
            timestamp: new Date().toISOString(),
            source: 'mock'
        };
    }

    async getDailyChange(symbol) {
        return {
            symbol,
            daily_change: 2.45,
            current_price: 150.25,
            previous_close: 146.67,
            change_dollar: 3.58,
            timestamp: new Date().toISOString(),
            source: 'mock'
        };
    }

    async getTechnicalIndicators(symbol, options) {
        return {
            symbol,
            current_price: 150.25,
            indicators: {
                sma: {
                    '14': 148.75,
                    '20': 149.20,
                    '50': 151.80,
                    '200': 145.30
                },
                rsi: {
                    '14': 65.4
                },
                atr: {
                    '14': 2.85
                }
            },
            signals: {
                trend: 'bullish',
                strength: 'moderate',
                rsi_signal: 'neutral',
                support_level: 148.75,
                resistance_level: 152.50
            },
            timestamp: new Date().toISOString(),
            source: 'mock'
        };
    }

    async getCandlestickPatterns(symbol, options) {
        return {
            symbol,
            timestamp: new Date().toISOString(),
            patterns: [
                {
                    pattern: 'hammer',
                    confidence: 0.85,
                    date: new Date().toISOString(),
                    price: 150.25,
                    signal: 'bullish',
                    strength: 'strong'
                },
                {
                    pattern: 'doji',
                    confidence: 0.72,
                    date: new Date(Date.now() - 86400000).toISOString(),
                    price: 148.50,
                    signal: 'neutral',
                    strength: 'moderate'
                }
            ],
            summary: {
                total_patterns: 2,
                bullish_patterns: 1,
                bearish_patterns: 0,
                strongest_signal: 'hammer',
                overall_sentiment: 'bullish'
            },
            source: 'mock'
        };
    }

    async getNewsArticles(options) {
        return {
            items: [
                {
                    id: 'demo-1',
                    headline: 'AAPL Reports Strong Q4 Earnings, Beats Estimates',
                    author: 'Market Analyst',
                    content: 'Apple reported strong Q4 earnings...',
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    summary: 'Apple reported strong Q4 earnings, beating analyst estimates with strong iPhone sales.',
                    url: 'https://example.com/article1',
                    symbols: ['AAPL'],
                    source: 'demo',
                    type: 'news'
                },
                {
                    id: 'demo-2',
                    headline: 'iPhone 15 Sales Exceed Expectations in Holiday Quarter',
                    author: 'Tech Reporter',
                    content: 'iPhone 15 sales exceeded expectations...',
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    summary: 'iPhone 15 sales exceeded expectations in the holiday quarter with strong demand.',
                    url: 'https://example.com/article2',
                    symbols: ['AAPL'],
                    source: 'demo',
                    type: 'news'
                }
            ],
            total_count: 2,
            next_page_token: null,
            timestamp: new Date().toISOString(),
            source: 'mock'
        };
    }
}

async function demonstrateOptimizedPatterns() {
    console.log('🚀 Demonstrating Optimized Usage Patterns\n');

    // Initialize services
    const marketDataService = new MockMarketDataService();
    const queryOrchestrator = new QueryOrchestrator(marketDataService);
    const responseFormatter = new ResponseFormatter();

    // Test different query patterns
    const testQueries = [
        {
            name: 'Simple Quote Query',
            query: 'Get AAPL price',
            description: 'Basic price request - should get conversational response with volume analysis'
        },
        {
            name: 'Performance Query',
            query: 'How did AAPL perform today?',
            description: 'Performance request - should include daily change and insights'
        },
        {
            name: 'Technical Analysis Query',
            query: 'Analyze AAPL technically',
            description: 'Technical request - should include indicators and patterns'
        },
        {
            name: 'News Query',
            query: 'What\'s the latest news about AAPL?',
            description: 'News request - should include news context and sentiment'
        },
        {
            name: 'Comprehensive Query',
            query: 'Give me a complete analysis of AAPL',
            description: 'Comprehensive request - should include all data types'
        },
        {
            name: 'Expand Query',
            query: 'expand',
            description: 'Expand request - should provide detailed breakdown'
        }
    ];

    for (const testCase of testQueries) {
        console.log(`\n${'='.repeat(60)}`);
        console.log(`📋 ${testCase.name}`);
        console.log(`💬 Query: "${testCase.query}"`);
        console.log(`📝 Description: ${testCase.description}`);
        console.log(`${'='.repeat(60)}`);

        try {
            // Simulate user interaction
            const userId = 'demo-user-123';
            const channelId = 'demo-channel-456';

            // Orchestrate the query
            console.log('\n🔄 Orchestrating query...');
            const orchestrationResult = await queryOrchestrator.orchestrateQuery(
                testCase.query, 
                userId, 
                channelId
            );

            console.log('✅ Orchestration completed!');
            console.log(`📊 Strategy: ${orchestrationResult.metadata.strategy}`);
            console.log(`📈 Data Points: ${orchestrationResult.metadata.dataPoints}`);
            console.log(`⏱️ Processing Time: ${orchestrationResult.metadata.processingTime}ms`);
            console.log(`🎯 Response Depth: ${orchestrationResult.responseDepth}`);

            // Format the response
            console.log('\n🎨 Formatting response...');
            let formattedResponse;
            
            if (testCase.query.toLowerCase().includes('expand')) {
                formattedResponse = responseFormatter.formatExpandResponse(
                    orchestrationResult, 
                    'Get AAPL price' // Simulate original query
                );
            } else {
                formattedResponse = responseFormatter.formatMainResponse(
                    orchestrationResult, 
                    testCase.query
                );
            }

            console.log('✅ Response formatted!');
            console.log(`📝 Embed Count: ${formattedResponse.embeds.length}`);
            console.log(`💡 Suggestions: ${formattedResponse.embeds[formattedResponse.embeds.length - 1]?.data?.fields?.length || 0} suggestions`);

            // Show response structure
            console.log('\n📋 Response Structure:');
            console.log(`• Symbol: ${formattedResponse.metadata.symbol}`);
            console.log(`• Response Depth: ${formattedResponse.metadata.responseDepth}`);
            console.log(`• Data Points: ${formattedResponse.metadata.dataPoints}`);
            console.log(`• Processing Time: ${formattedResponse.metadata.processingTime}ms`);

            // Show insights summary
            if (orchestrationResult.insights && orchestrationResult.insights.length > 0) {
                console.log('\n💡 Key Insights Generated:');
                const flatInsights = orchestrationResult.insights.flat().filter(i => i && i.length > 0);
                flatInsights.slice(0, 3).forEach((insight, index) => {
                    console.log(`  ${index + 1}. ${insight}`);
                });
            }

            // Show suggestions
            if (orchestrationResult.suggestions && orchestrationResult.suggestions.length > 0) {
                console.log('\n💬 Progressive Disclosure Suggestions:');
                orchestrationResult.suggestions.slice(0, 3).forEach((suggestion, index) => {
                    console.log(`  ${index + 1}. ${suggestion}`);
                });
            }

        } catch (error) {
            console.error(`❌ Error in ${testCase.name}:`, error.message);
        }
    }

    // Show user preference learning
    console.log('\n\n🧠 User Preference Learning Demo');
    console.log('='.repeat(60));
    
    const userId = 'demo-user-123';
    const userHistory = queryOrchestrator.getUserInteractionHistory(userId);
    
    console.log('📊 User Interaction History:');
    console.log(`• Preferred Depth: ${userHistory.preferredDepth}`);
    console.log(`• Total Queries: ${userHistory.commonQueries?.length || 0}`);
    console.log(`• Last Interaction: ${userHistory.lastInteraction || 'None'}`);
    
    if (userHistory.commonQueries && userHistory.commonQueries.length > 0) {
        console.log('\n📝 Recent Query Patterns:');
        userHistory.commonQueries.slice(-5).forEach((query, index) => {
            console.log(`  ${index + 1}. ${query.intent} (${query.complexity}) - ${query.timestamp}`);
        });
    }

    console.log('\n🎯 Optimization Benefits:');
    console.log('✅ **Conversational Depth**: Starts simple, builds complexity');
    console.log('✅ **Smart Batching**: Parallel requests for better performance');
    console.log('✅ **Volume Analysis**: Always included as requested');
    console.log('✅ **Progressive Disclosure**: Clear paths to deeper analysis');
    console.log('✅ **User Learning**: Adapts to individual preferences');
    console.log('✅ **Performance Focus**: Optimized for speed and efficiency');

    console.log('\n🚀 The bot now provides:');
    console.log('• **Quick responses** for simple queries (<2 seconds)');
    console.log('• **Rich insights** with volume analysis and order flow');
    console.log('• **Progressive depth** based on user engagement');
    console.log('• **Smart caching** and parallel processing');
    console.log('• **Professional formatting** with clear trading insights');
}

// Run the demonstration
if (require.main === module) {
    demonstrateOptimizedPatterns()
        .then(() => {
            console.log('\n🎉 Demonstration completed successfully!');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n💥 Demonstration failed:', error);
            process.exit(1);
        });
}

module.exports = { demonstrateOptimizedPatterns };
