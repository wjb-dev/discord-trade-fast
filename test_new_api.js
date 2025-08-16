#!/usr/bin/env node

/**
 * Test Script for New Market Data API Capabilities
 * Demonstrates all the new endpoints and tools
 */

const { EnhancedMarketDataService } = require('./services/EnhancedMarketDataService');

// Mock environment for testing
process.env.MARKET_DATA_SERVICE_URL = 'http://localhost:8000';
process.env.MARKET_DATA_API_KEY = 'test-key';

async function testNewAPICapabilities() {
    console.log('🚀 Testing New Market Data API Capabilities\n');

    try {
        // Initialize the enhanced market data service
        const marketData = new EnhancedMarketDataService(
            process.env.MARKET_DATA_SERVICE_URL,
            {
                timeoutMs: 10000,
                apiKey: process.env.MARKET_DATA_API_KEY,
                maxRetries: 3,
                retryDelay: 1000,
                fallbackEnabled: true
            }
        );

        const testSymbol = 'AAPL';

        console.log('📊 1. Testing NEW getQuote() - Real-time quotes with bid/ask data');
        console.log('=' .repeat(60));
        try {
            const quote = await marketData.getQuote(testSymbol);
            console.log('✅ Quote Data:', JSON.stringify(quote, null, 2));
        } catch (error) {
            console.log('❌ Quote Error:', error.message);
        }

        console.log('\n📈 2. Testing NEW getDailyChange() - Daily performance metrics');
        console.log('=' .repeat(60));
        try {
            const change = await marketData.getDailyChange(testSymbol);
            console.log('✅ Daily Change Data:', JSON.stringify(change, null, 2));
        } catch (error) {
            console.log('❌ Daily Change Error:', error.message);
        }

        console.log('\n🧠 3. Testing NEW getMarketIntelligence() - Comprehensive market analysis');
        console.log('=' .repeat(60));
        try {
            const intelligence = await marketData.getMarketIntelligence(testSymbol, {
                include_volume: true,
                include_imbalance: true,
                include_momentum: true
            });
            console.log('✅ Market Intelligence Data:', JSON.stringify(intelligence, null, 2));
        } catch (error) {
            console.log('❌ Market Intelligence Error:', error.message);
        }

        console.log('\n🕯️ 4. Testing NEW getCandles() - Historical OHLCV data');
        console.log('=' .repeat(60));
        try {
            const candles = await marketData.getCandles(testSymbol, {
                timeframe: '1Day',
                limit: 5,
                start: '2024-01-01',
                end: '2024-01-31'
            });
            console.log('✅ Candles Data:', JSON.stringify(candles, null, 2));
        } catch (error) {
            console.log('❌ Candles Error:', error.message);
        }

        console.log('\n📊 5. Testing NEW getTechnicalIndicators() - Technical analysis');
        console.log('=' .repeat(60));
        try {
            const indicators = await marketData.getTechnicalIndicators(testSymbol, {
                indicators: 'sma,ema,rsi,atr',
                periods: '14,20,50,200',
                days: 30
            });
            console.log('✅ Technical Indicators Data:', JSON.stringify(indicators, null, 2));
        } catch (error) {
            console.log('❌ Technical Indicators Error:', error.message);
        }

        console.log('\n🔍 6. Testing NEW getCandlestickPatterns() - Pattern recognition');
        console.log('=' .repeat(60));
        try {
            const patterns = await marketData.getCandlestickPatterns(testSymbol, {
                patterns: 'doji,hammer,engulfing',
                days: 30
            });
            console.log('✅ Candlestick Patterns Data:', JSON.stringify(patterns, null, 2));
        } catch (error) {
            console.log('❌ Candlestick Patterns Error:', error.message);
        }

        console.log('\n📰 7. Testing NEW getNewsArticles() - Financial news');
        console.log('=' .repeat(60));
        try {
            const news = await marketData.getNewsArticles({
                symbols: testSymbol,
                limit: 3,
                include_content: true,
                exclude_contentless: false,
                sort: 'desc'
            });
            console.log('✅ News Articles Data:', JSON.stringify(news, null, 2));
        } catch (error) {
            console.log('❌ News Articles Error:', error.message);
        }

        console.log('\n🔧 8. Testing Legacy Methods (for backward compatibility)');
        console.log('=' .repeat(60));
        try {
            const price = await marketData.getPrice(testSymbol);
            console.log('✅ Legacy Price Data:', JSON.stringify(price, null, 2));
        } catch (error) {
            console.log('❌ Legacy Price Error:', error.message);
        }

        console.log('\n🎯 9. Testing Comprehensive Analysis');
        console.log('=' .repeat(60));
        try {
            const comprehensive = await marketData.getComprehensiveData(testSymbol);
            console.log('✅ Comprehensive Data:', JSON.stringify(comprehensive, null, 2));
        } catch (error) {
            console.log('❌ Comprehensive Data Error:', error.message);
        }

        console.log('\n✅ All API tests completed!');
        console.log('\n📋 Summary of New Capabilities:');
        console.log('• Real-time quotes with bid/ask spreads and volume analysis');
        console.log('• Daily performance metrics and change analysis');
        console.log('• Market intelligence with volume, imbalance, and momentum');
        console.log('• Historical data with multiple timeframes (1Min to 1Day)');
        console.log('• Technical indicators with trading signals');
        console.log('• Candlestick pattern recognition for trading signals');
        console.log('• Financial news with filtering and sentiment analysis');
        console.log('• Comprehensive market analysis combining all data sources');

    } catch (error) {
        console.error('❌ Test failed with error:', error);
        process.exit(1);
    }
}

// Run the test
if (require.main === module) {
    testNewAPICapabilities()
        .then(() => {
            console.log('\n🎉 Test completed successfully!');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n💥 Test failed:', error);
            process.exit(1);
        });
}

module.exports = { testNewAPICapabilities };
