// Market Data Quality Monitor
// File: services/MarketDataQualityMonitor.js

const logger = require('../src/core/Logger');
const constants = require('../src/config/constants');

/**
 * Market Data Quality Monitor
 * Provides real-time quality indicators and reliability metrics
 */
class MarketDataQualityMonitor {
    constructor() {
        // Quality metrics tracking
        this.qualityMetrics = {
            overall: {
                score: 100,
                reliability: 'high',
                freshness: 'real-time',
                completeness: 100,
                lastUpdate: Date.now()
            },
            services: new Map(),
            symbols: new Map(),
            trends: []
        };
        
        // Performance tracking
        this.performanceMetrics = {
            responseTimes: [],
            errorRates: [],
            uptime: 100,
            lastCheck: Date.now()
        };
        
        // Alert thresholds
        this.alertThresholds = {
            qualityScore: 70,
            responseTime: constants.TIME.TEN_SECONDS,
            errorRate: 0.1, // 10%
            uptime: 95
        };
        
        // Start monitoring
        this.startMonitoring();
    }
    
    /**
     * Start quality monitoring
     */
    startMonitoring() {
        // Update quality metrics every 30 seconds
        setInterval(() => {
            this.updateQualityMetrics();
        }, constants.TIME.THIRTY_SECONDS);
        
        // Update performance metrics every minute
        setInterval(() => {
            this.updatePerformanceMetrics();
        }, constants.TIME.ONE_MINUTE);
        
        // Generate quality report every 5 minutes
        setInterval(() => {
            this.generateQualityReport();
        }, constants.TIME.FIVE_MINUTES);
        
        logger.info('Market data quality monitoring started');
    }
    
    /**
     * Record service performance
     */
    recordServicePerformance(serviceName, metrics) {
        if (!this.qualityMetrics.services.has(serviceName)) {
            this.qualityMetrics.services.set(serviceName, {
                score: 100,
                reliability: 'high',
                freshness: 'real-time',
                completeness: 100,
                responseTime: 0,
                errorRate: 0,
                uptime: 100,
                lastUpdate: Date.now(),
                requestCount: 0,
                successCount: 0,
                errorCount: 0
            });
        }
        
        const service = this.qualityMetrics.services.get(serviceName);
        
        // Update metrics
        service.lastUpdate = Date.now();
        service.requestCount++;
        
        if (metrics.success) {
            service.successCount++;
            service.responseTime = metrics.responseTime || service.responseTime;
        } else {
            service.errorCount++;
        }
        
        // Calculate error rate
        service.errorRate = service.errorCount / service.requestCount;
        
        // Update service score
        service.score = this.calculateServiceScore(service);
        service.reliability = this.getReliabilityLevel(service.score);
        service.uptime = ((service.successCount / service.requestCount) * 100);
        
        // Update freshness based on last successful request
        if (metrics.success) {
            service.freshness = this.calculateFreshness(metrics.timestamp);
        }
        
        this.qualityMetrics.services.set(serviceName, service);
    }
    
    /**
     * Record symbol data quality
     */
    recordSymbolQuality(symbol, data, source) {
        if (!this.qualityMetrics.symbols.has(symbol)) {
            this.qualityMetrics.symbols.set(symbol, {
                score: 100,
                reliability: 'high',
                freshness: 'real-time',
                completeness: 100,
                lastUpdate: Date.now(),
                sources: new Map(),
                dataQuality: []
            });
        }
        
        const symbolMetrics = this.qualityMetrics.symbols.get(symbol);
        
        // Calculate data quality
        const quality = this.calculateDataQuality(data);
        
        // Update source-specific metrics
        if (!symbolMetrics.sources.has(source)) {
            symbolMetrics.sources.set(source, {
                score: 100,
                reliability: 'high',
                freshness: 'real-time',
                completeness: 100,
                lastUpdate: Date.now(),
                requestCount: 0,
                successCount: 0
            });
        }
        
        const sourceMetrics = symbolMetrics.sources.get(source);
        sourceMetrics.lastUpdate = Date.now();
        sourceMetrics.requestCount++;
        sourceMetrics.successCount++;
        
        // Update source metrics
        sourceMetrics.score = quality.score;
        sourceMetrics.reliability = quality.reliability;
        sourceMetrics.freshness = quality.freshness;
        sourceMetrics.completeness = quality.completeness;
        
        // Update symbol metrics
        symbolMetrics.lastUpdate = Date.now();
        symbolMetrics.dataQuality.push({
            timestamp: Date.now(),
            quality,
            source
        });
        
        // Keep only recent quality data
        if (symbolMetrics.dataQuality.length > 100) {
            symbolMetrics.dataQuality = symbolMetrics.dataQuality.slice(-100);
        }
        
        // Calculate overall symbol quality
        symbolMetrics.score = this.calculateSymbolScore(symbolMetrics);
        symbolMetrics.reliability = this.getReliabilityLevel(symbolMetrics.score);
        symbolMetrics.freshness = this.getAverageFreshness(symbolMetrics.dataQuality);
        symbolMetrics.completeness = this.getAverageCompleteness(symbolMetrics.dataQuality);
        
        this.qualityMetrics.symbols.set(symbol, symbolMetrics);
    }
    
    /**
     * Record response time
     */
    recordResponseTime(responseTime) {
        this.performanceMetrics.responseTimes.push({
            timestamp: Date.now(),
            responseTime
        });
        
        // Keep only recent response times
        if (this.performanceMetrics.responseTimes.length > 1000) {
            this.performanceMetrics.responseTimes = this.performanceMetrics.responseTimes.slice(-1000);
        }
    }
    
    /**
     * Record error occurrence
     */
    recordError(error) {
        this.performanceMetrics.errorRates.push({
            timestamp: Date.now(),
            error: error.message,
            type: error.name
        });
        
        // Keep only recent errors
        if (this.performanceMetrics.errorRates.length > 1000) {
            this.performanceMetrics.errorRates = this.performanceMetrics.slice(-1000);
        }
    }
    
    /**
     * Calculate data quality metrics
     */
    calculateDataQuality(data) {
        if (!data) {
            return {
                score: 0,
                reliability: 'unknown',
                freshness: 'unknown',
                completeness: 0
            };
        }
        
        let score = 100;
        let completeness = 100;
        
        // Check required fields
        const requiredFields = ['symbol', 'last', 'timestamp'];
        const presentFields = requiredFields.filter(field => data[field] !== undefined);
        completeness = (presentFields.length / requiredFields.length) * 100;
        
        // Deduct points for missing fields
        score -= (100 - completeness);
        
        // Check data freshness
        let freshness = 'unknown';
        if (data.timestamp) {
            const age = Date.now() - new Date(data.timestamp).getTime();
            if (age < constants.TIME.ONE_MINUTE) {
                freshness = 'real-time';
                score += 10; // Bonus for real-time data
            } else if (age < constants.TIME.FIVE_MINUTES) {
                freshness = 'very-recent';
                score += 5;
            } else if (age < constants.TIME.ONE_HOUR) {
                freshness = 'recent';
            } else {
                freshness = 'stale';
                score -= 20; // Penalty for stale data
            }
        }
        
        // Check data validity
        if (data.last && typeof data.last === 'number' && data.last > 0) {
            score += 10; // Bonus for valid price data
        } else {
            score -= 30; // Penalty for invalid price data
        }
        
        // Ensure score is within bounds
        score = Math.max(0, Math.min(100, score));
        
        return {
            score,
            reliability: this.getReliabilityLevel(score),
            freshness,
            completeness
        };
    }
    
    /**
     * Calculate service score
     */
    calculateServiceScore(service) {
        let score = 100;
        
        // Deduct points for errors
        if (service.errorRate > 0) {
            score -= service.errorRate * 50; // Up to 50 points for errors
        }
        
        // Deduct points for slow response times
        if (service.responseTime > constants.TIME.TEN_SECONDS) {
            score -= 20;
        } else if (service.responseTime > constants.TIME.FIVE_SECONDS) {
            score -= 10;
        }
        
        // Bonus for high uptime
        if (service.uptime > 99) {
            score += 10;
        }
        
        return Math.max(0, Math.min(100, score));
    }
    
    /**
     * Calculate symbol score
     */
    calculateSymbolScore(symbolMetrics) {
        if (symbolMetrics.dataQuality.length === 0) return 100;
        
        const recentQuality = symbolMetrics.dataQuality.slice(-10); // Last 10 data points
        const averageScore = recentQuality.reduce((sum, item) => sum + item.quality.score, 0) / recentQuality.length;
        
        return Math.round(averageScore);
    }
    
    /**
     * Get reliability level based on score
     */
    getReliabilityLevel(score) {
        if (score >= 90) return 'high';
        if (score >= 70) return 'medium';
        if (score >= 50) return 'low';
        return 'unknown';
    }
    
    /**
     * Calculate freshness level
     */
    calculateFreshness(timestamp) {
        if (!timestamp) return 'unknown';
        
        const age = Date.now() - new Date(timestamp).getTime();
        
        if (age < constants.TIME.ONE_MINUTE) return 'real-time';
        if (age < constants.TIME.FIVE_MINUTES) return 'very-recent';
        if (age < constants.TIME.ONE_HOUR) return 'recent';
        return 'stale';
    }
    
    /**
     * Get average freshness from quality data
     */
    getAverageFreshness(qualityData) {
        if (qualityData.length === 0) return 'unknown';
        
        const freshnessScores = {
            'real-time': 100,
            'very-recent': 90,
            'recent': 70,
            'stale': 30,
            'unknown': 0
        };
        
        const totalScore = qualityData.reduce((sum, item) => sum + freshnessScores[item.quality.freshness], 0);
        const averageScore = totalScore / qualityData.length;
        
        if (averageScore >= 90) return 'real-time';
        if (averageScore >= 70) return 'very-recent';
        if (averageScore >= 50) return 'recent';
        return 'stale';
    }
    
    /**
     * Get average completeness from quality data
     */
    getAverageCompleteness(qualityData) {
        if (qualityData.length === 0) return 100;
        
        const totalCompleteness = qualityData.reduce((sum, item) => sum + item.quality.completeness, 0);
        return Math.round(totalCompleteness / qualityData.length);
    }
    
    /**
     * Update overall quality metrics
     */
    updateQualityMetrics() {
        const services = Array.from(this.qualityMetrics.services.values());
        const symbols = Array.from(this.qualityMetrics.symbols.values());
        
        if (services.length === 0 && symbols.length === 0) return;
        
        // Calculate overall service quality
        let overallScore = 100;
        let overallReliability = 'high';
        let overallFreshness = 'real-time';
        let overallCompleteness = 100;
        
        if (services.length > 0) {
            const serviceScores = services.map(s => s.score);
            overallScore = Math.round(serviceScores.reduce((sum, score) => sum + score, 0) / serviceScores.length);
            overallReliability = this.getReliabilityLevel(overallScore);
        }
        
        if (symbols.length > 0) {
            const symbolScores = symbols.map(s => s.score);
            const symbolCompleteness = symbols.map(s => s.completeness);
            
            overallScore = Math.round((overallScore + symbolScores.reduce((sum, score) => sum + score, 0) / symbolScores.length) / 2);
            overallCompleteness = Math.round(symbolCompleteness.reduce((sum, comp) => sum + comp, 0) / symbolCompleteness.length);
        }
        
        // Update overall metrics
        this.qualityMetrics.overall = {
            score: overallScore,
            reliability: overallReliability,
            freshness: overallFreshness,
            completeness: overallCompleteness,
            lastUpdate: Date.now()
        };
        
        // Check for alerts
        this.checkAlerts();
    }
    
    /**
     * Update performance metrics
     */
    updatePerformanceMetrics() {
        const now = Date.now();
        
        // Calculate average response time
        if (this.performanceMetrics.responseTimes.length > 0) {
            const recentResponseTimes = this.performanceMetrics.responseTimes.filter(
                rt => now - rt.timestamp < constants.TIME.ONE_MINUTE
            );
            
            if (recentResponseTimes.length > 0) {
                const averageResponseTime = recentResponseTimes.reduce((sum, rt) => sum + rt.responseTime, 0) / recentResponseTimes.length;
                this.performanceMetrics.averageResponseTime = Math.round(averageResponseTime);
            }
        }
        
        // Calculate error rate
        if (this.performanceMetrics.errorRates.length > 0) {
            const recentErrors = this.performanceMetrics.errorRates.filter(
                err => now - err.timestamp < constants.TIME.ONE_MINUTE
            );
            
            const totalRequests = this.getTotalRequests();
            if (totalRequests > 0) {
                this.performanceMetrics.errorRate = recentErrors.length / totalRequests;
            }
        }
        
        // Calculate uptime
        this.performanceMetrics.uptime = this.calculateUptime();
        this.performanceMetrics.lastCheck = now;
    }
    
    /**
     * Get total requests across all services
     */
    getTotalRequests() {
        let total = 0;
        for (const service of this.qualityMetrics.services.values()) {
            total += service.requestCount;
        }
        return total;
    }
    
    /**
     * Calculate uptime percentage
     */
    calculateUptime() {
        const services = Array.from(this.qualityMetrics.services.values());
        if (services.length === 0) return 100;
        
        const totalUptime = services.reduce((sum, service) => sum + service.uptime, 0);
        return Math.round(totalUptime / services.length);
    }
    
    /**
     * Check for quality alerts
     */
    checkAlerts() {
        const alerts = [];
        
        // Check overall quality score
        if (this.qualityMetrics.overall.score < this.alertThresholds.qualityScore) {
            alerts.push({
                type: 'quality_score_low',
                message: `Overall quality score is ${this.qualityMetrics.overall.score}, below threshold of ${this.alertThresholds.qualityScore}`,
                severity: 'warning',
                timestamp: new Date().toISOString()
            });
        }
        
        // Check response time
        if (this.performanceMetrics.averageResponseTime > this.alertThresholds.responseTime) {
            alerts.push({
                type: 'response_time_high',
                message: `Average response time is ${this.performanceMetrics.averageResponseTime}ms, above threshold of ${this.alertThresholds.responseTime}ms`,
                severity: 'warning',
                timestamp: new Date().toISOString()
            });
        }
        
        // Check error rate
        if (this.performanceMetrics.errorRate > this.alertThresholds.errorRate) {
            alerts.push({
                type: 'error_rate_high',
                message: `Error rate is ${(this.performanceMetrics.errorRate * 100).toFixed(1)}%, above threshold of ${(this.alertThresholds.errorRate * 100).toFixed(1)}%`,
                severity: 'error',
                timestamp: new Date().toISOString()
            });
        }
        
        // Check uptime
        if (this.performanceMetrics.uptime < this.alertThresholds.uptime) {
            alerts.push({
                type: 'uptime_low',
                message: `Uptime is ${this.performanceMetrics.uptime}%, below threshold of ${this.alertThresholds.uptime}%`,
                severity: 'error',
                timestamp: new Date().toISOString()
            });
        }
        
        // Log alerts
        alerts.forEach(alert => {
            if (alert.severity === 'error') {
                logger.error('Market data quality alert:', alert);
            } else {
                logger.warn('Market data quality alert:', alert);
            }
        });
        
        return alerts;
    }
    
    /**
     * Generate quality report
     */
    generateQualityReport() {
        const report = {
            timestamp: new Date().toISOString(),
            overall: this.qualityMetrics.overall,
            performance: this.performanceMetrics,
            services: Object.fromEntries(this.qualityMetrics.services),
            symbols: Object.fromEntries(this.qualityMetrics.symbols),
            alerts: this.checkAlerts()
        };
        
        logger.info('Market data quality report generated', {
            overallScore: report.overall.score,
            uptime: report.performance.uptime,
            errorRate: report.performance.errorRate,
            alertCount: report.alerts.length
        });
        
        return report;
    }
    
    /**
     * Get current quality status
     */
    getQualityStatus() {
        return {
            overall: this.qualityMetrics.overall,
            performance: this.performanceMetrics,
            serviceCount: this.qualityMetrics.services.size,
            symbolCount: this.qualityMetrics.symbols.size,
            lastUpdate: new Date(this.qualityMetrics.overall.lastUpdate).toISOString()
        };
    }
    
    /**
     * Get service quality by name
     */
    getServiceQuality(serviceName) {
        return this.qualityMetrics.services.get(serviceName) || null;
    }
    
    /**
     * Get symbol quality by symbol
     */
    getSymbolQuality(symbol) {
        return this.qualityMetrics.symbols.get(symbol) || null;
    }
    
    /**
     * Reset quality metrics
     */
    resetMetrics() {
        this.qualityMetrics.services.clear();
        this.qualityMetrics.symbols.clear();
        this.performanceMetrics.responseTimes = [];
        this.performanceMetrics.errorRates = [];
        
        logger.info('Market data quality metrics reset');
    }
}

module.exports = MarketDataQualityMonitor;
