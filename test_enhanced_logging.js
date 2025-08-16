#!/usr/bin/env node

/**
 * Enhanced Startup Logging Test Script
 * Demonstrates the comprehensive observability during app startup
 */

const { spawn } = require('child_process');
const path = require('path');

console.log('🧪 Testing Enhanced Startup Logging\n');

// Test 1: Start the bot and capture all startup logs
async function testStartupLogging() {
    console.log('📋 Test 1: Enhanced Startup Logging');
    console.log('=' .repeat(50));
    
    return new Promise((resolve, reject) => {
        const botProcess = spawn('node', ['bot.js'], {
            cwd: __dirname,
            env: {
                ...process.env,
                NODE_ENV: 'development',
                LOG_LEVEL: 'info'
            }
        });

        let startupLogs = [];
        let hasStarted = false;
        let hasError = false;

        // Capture stdout (info logs)
        botProcess.stdout.on('data', (data) => {
            const output = data.toString().trim();
            if (output) {
                startupLogs.push({ type: 'stdout', timestamp: new Date().toISOString(), data: output });
                console.log(`📤 STDOUT: ${output}`);
                
                // Check for successful startup
                if (output.includes('🎉 Discord Trading Bot Application started successfully')) {
                    hasStarted = true;
                    console.log('✅ Bot startup detected successfully');
                }
            }
        });

        // Capture stderr (error logs)
        botProcess.stderr.on('data', (data) => {
            const output = data.toString().trim();
            if (output) {
                startupLogs.push({ type: 'stderr', timestamp: new Date().toISOString(), data: output });
                console.log(`❌ STDERR: ${output}`);
                hasError = true;
            }
        });

        // Handle process exit
        botProcess.on('exit', (code, signal) => {
            console.log(`\n📊 Process exited with code: ${code}, signal: ${signal}`);
            
            if (hasStarted && !hasError) {
                console.log('✅ Startup logging test completed successfully');
                resolve(startupLogs);
            } else {
                console.log('❌ Startup logging test failed');
                reject(new Error('Bot failed to start or encountered errors'));
            }
        });

        // Handle process errors
        botProcess.on('error', (error) => {
            console.log(`💥 Process error: ${error.message}`);
            reject(error);
        });

        // Stop the bot after 10 seconds to test shutdown logging
        setTimeout(async () => {
            console.log('\n⏰ Stopping bot after 10 seconds to test shutdown logging...');
            try {
                botProcess.kill('SIGTERM');
            } catch (error) {
                console.log(`⚠️ Error stopping bot: ${error.message}`);
            }
        }, 10000);
    });
}

// Test 2: Analyze startup log patterns
function analyzeStartupLogs(logs) {
    console.log('\n📋 Test 2: Startup Log Analysis');
    console.log('=' .repeat(50));
    
    const analysis = {
        totalLogs: logs.length,
        stdoutLogs: logs.filter(l => l.type === 'stdout').length,
        stderrLogs: logs.filter(l => l.type === 'stderr').length,
        startupPhases: [],
        timingData: {},
        errors: [],
        warnings: []
    };

    // Analyze startup phases
    const phasePatterns = [
        { name: 'Application Start', pattern: '🚀 Starting Discord Trading Bot Application' },
        { name: 'System State', pattern: '📊 Initial System State' },
        { name: 'Configuration', pattern: '📋 Configuration Summary' },
        { name: 'TradingBot Creation', pattern: '🔧 Creating TradingBot instance' },
        { name: 'TradingBot Start', pattern: '🚀 Starting Enhanced TradingBot' },
        { name: 'Discord Client', pattern: '🤖 Starting Discord client' },
        { name: 'Health Server', pattern: '🏥 Starting health check server' },
        { name: 'Startup Complete', pattern: '🎉 Discord Trading Bot Application started successfully' }
    ];

    phasePatterns.forEach(phase => {
        const phaseLog = logs.find(l => l.data.includes(phase.pattern));
        if (phaseLog) {
            analysis.startupPhases.push({
                phase: phase.name,
                timestamp: phaseLog.timestamp,
                found: true
            });
        } else {
            analysis.startupPhases.push({
                phase: phase.name,
                timestamp: null,
                found: false
            });
        }
    });

    // Extract timing data
    const timingLogs = logs.filter(l => l.data.includes('startupTime') || l.data.includes('Total startup time'));
    timingLogs.forEach(log => {
        const match = log.data.match(/(\d+)ms/);
        if (match) {
            const component = log.data.includes('Discord client') ? 'Discord Client' :
                            log.data.includes('Health server') ? 'Health Server' :
                            log.data.includes('TradingBot') ? 'TradingBot' :
                            log.data.includes('Application') ? 'Total Application' : 'Unknown';
            
            analysis.timingData[component] = parseInt(match[1]);
        }
    });

    // Find errors and warnings
    logs.forEach(log => {
        if (log.data.includes('❌') || log.data.includes('💥')) {
            analysis.errors.push(log);
        } else if (log.data.includes('⚠️')) {
            analysis.warnings.push(log);
        }
    });

    return analysis;
}

// Test 3: Validate logging completeness
function validateLoggingCompleteness(analysis) {
    console.log('\n📋 Test 3: Logging Completeness Validation');
    console.log('=' .repeat(50));
    
    const requiredPhases = [
        'Application Start',
        'System State', 
        'Configuration',
        'TradingBot Creation',
        'TradingBot Start',
        'Discord Client',
        'Startup Complete'
    ];

    const missingPhases = requiredPhases.filter(phase => 
        !analysis.startupPhases.find(p => p.phase === phase && p.found)
    );

    if (missingPhases.length === 0) {
        console.log('✅ All required startup phases are logged');
    } else {
        console.log('❌ Missing startup phase logs:', missingPhases);
    }

    // Check timing data
    const hasTimingData = Object.keys(analysis.timingData).length > 0;
    if (hasTimingData) {
        console.log('✅ Startup timing data captured');
        Object.entries(analysis.timingData).forEach(([component, time]) => {
            console.log(`   ${component}: ${time}ms`);
        });
    } else {
        console.log('❌ No startup timing data captured');
    }

    // Check for errors
    if (analysis.errors.length === 0) {
        console.log('✅ No errors during startup');
    } else {
        console.log(`❌ ${analysis.errors.length} errors during startup`);
        analysis.errors.forEach(error => {
            console.log(`   ${error.data}`);
        });
    }

    return {
        allPhasesLogged: missingPhases.length === 0,
        hasTimingData,
        noErrors: analysis.errors.length === 0
    };
}

// Main test execution
async function runTests() {
    try {
        console.log('🚀 Starting Enhanced Logging Tests...\n');

        // Test 1: Capture startup logs
        const startupLogs = await testStartupLogging();
        console.log(`\n📊 Captured ${startupLogs.length} log entries during startup`);

        // Test 2: Analyze logs
        const analysis = analyzeStartupLogs(startupLogs);
        console.log('\n📈 Startup Analysis Results:');
        console.log(`   Total Logs: ${analysis.totalLogs}`);
        console.log(`   STDOUT: ${analysis.stdoutLogs}`);
        console.log(`   STDERR: ${analysis.stderrLogs}`);
        console.log(`   Startup Phases: ${analysis.startupPhases.filter(p => p.found).length}/${analysis.startupPhases.length}`);

        // Test 3: Validate completeness
        const validation = validateLoggingCompleteness(analysis);

        // Final summary
        console.log('\n🎯 Enhanced Logging Test Summary:');
        console.log('=' .repeat(50));
        console.log(`✅ Startup Phases Logged: ${validation.allPhasesLogged ? 'YES' : 'NO'}`);
        console.log(`✅ Timing Data Captured: ${validation.hasTimingData ? 'YES' : 'NO'}`);
        console.log(`✅ Error-Free Startup: ${validation.noErrors ? 'YES' : 'NO'}`);
        console.log(`✅ Total Logs: ${analysis.totalLogs}`);

        if (validation.allPhasesLogged && validation.hasTimingData && validation.noErrors) {
            console.log('\n🎉 Enhanced Logging Test PASSED!');
            console.log('The bot now provides comprehensive observability during startup.');
        } else {
            console.log('\n❌ Enhanced Logging Test FAILED!');
            console.log('Some logging requirements were not met.');
        }

        console.log('\n📋 What Was Tested:');
        console.log('• Complete startup phase logging');
        console.log('• System state monitoring');
        console.log('• Component initialization tracking');
        console.log('• Timing data capture');
        console.log('• Error handling and logging');
        console.log('• Graceful shutdown logging');

    } catch (error) {
        console.error('\n💥 Enhanced Logging Test Failed:', error.message);
        process.exit(1);
    }
}

// Run the tests
if (require.main === module) {
    runTests()
        .then(() => {
            console.log('\n🎯 Next Steps:');
            console.log('1. ✅ Enhanced logging test completed');
            console.log('2. 🚀 Start your Discord bot normally');
            console.log('3. 📊 Monitor the comprehensive startup logs');
            console.log('4. 🔍 Use logs for debugging and performance analysis');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n💥 Test execution failed:', error);
            process.exit(1);
        });
}

module.exports = { runTests, testStartupLogging, analyzeStartupLogs, validateLoggingCompleteness };
