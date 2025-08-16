// Query Performance Monitor
// File: src/core/QueryPerformanceMonitor.js

const logger = require('./Logger');
const constants = require('../config/constants');

/**
 * Query Performance Monitor
 * Tracks query performance and provides optimization recommendations for trading queries
 */
class QueryPerformanceMonitor {
    constructor() {
        // Performance tracking
        this.performanceData = {
            queries: new Map(),
            queryTypes: new Map(),
            channels: new Map(),
            timeSlots: new Map(),
            patterns: new Map()
        };

        // Performance metrics
        this.metrics = {
            totalQueries: 0,
            averageResponseTime: 0,
            cacheHitRate: 0,
            batchEfficiency: 0,
            tradingQueryPerformance: {},
            optimizationOpportunities: []
        };

        // Performance thresholds
        this.thresholds = {
            slowQueryThreshold: constants.TIME.TWO_SECONDS,
            verySlowQueryThreshold: constants.TIME.FIVE_SECONDS,
            cacheHitRateTarget: 0.7, // 70%
            batchEfficiencyTarget: 0.8, // 80%
            responseTimeTarget: constants.TIME.ONE_SECOND
        };

        // Optimization recommendations
        this.recommendations = {
            caching: [],
            batching: [],
            queryOptimization: [],
            systemOptimization: []
        };

        // Start monitoring
        this.startMonitoring();


    }

    /**
     * Start performance monitoring
     */
    startMonitoring() {
        // Update metrics every minute
        setInterval(() => {
            this.updateMetrics();
        }, constants.TIME.ONE_MINUTE);

        // Generate performance report every 5 minutes
        setInterval(() => {
            this.generatePerformanceReport();
        }, constants.TIME.FIVE_MINUTES);

        // Analyze optimization opportunities every 10 minutes
        setInterval(() => {
            this.analyzeOptimizationOpportunities();
        }, constants.TIME.TEN_MINUTES);
    }

    /**
     * Record query performance
     */
    recordQueryPerformance(queryData) {
        const {
            queryId,
            query,
            queryType,
            channelId,
            startTime,
            endTime,
            responseTime,
            cacheHit,
            batchOptimized,
            complexity,
            priority,
            success,
            error
        } = queryData;

        const performance = {
            queryId,
            query: query.substring(0, 100), // Truncate for storage
            queryType,
            channelId,
            startTime,
            endTime,
            responseTime,
            cacheHit,
            batchOptimized,
            complexity,
            priority,
            success,
            error: error?.message || null,
            timestamp: Date.now()
        };

        // Store individual query performance
        this.performanceData.queries.set(queryId, performance);

        // Update query type performance
        this.updateQueryTypePerformance(queryType, performance);

        // Update channel performance
        this.updateChannelPerformance(channelId, performance);

        // Update time slot performance
        this.updateTimeSlotPerformance(startTime, performance);

        // Update pattern performance
        this.updatePatternPerformance(query, performance);

        // Maintain performance data size
        this.maintainPerformanceDataSize();
    }

    /**
     * Update query type performance metrics
     */
    updateQueryTypePerformance(queryType, performance) {
        if (!this.performanceData.queryTypes.has(queryType)) {
            this.performanceData.queryTypes.set(queryType, {
                count: 0,
                totalResponseTime: 0,
                averageResponseTime: 0,
                cacheHits: 0,
                batchOptimizations: 0,
                errors: 0,
                complexityDistribution: {},
                priorityDistribution: {}
            });
        }

        const typeData = this.performanceData.queryTypes.get(queryType);
        typeData.count++;
        typeData.totalResponseTime += performance.responseTime;
        typeData.averageResponseTime = typeData.totalResponseTime / typeData.count;

        if (performance.cacheHit) typeData.cacheHits++;
        if (performance.batchOptimized) typeData.batchOptimizations++;
        if (!performance.success) typeData.errors++;

        // Update complexity distribution
        const complexity = performance.complexity || 1;
        typeData.complexityDistribution[complexity] = (typeData.complexityDistribution[complexity] || 0) + 1;

        // Update priority distribution
        const priority = performance.priority || 5;
        typeData.priorityDistribution[priority] = (typeData.priorityDistribution[priority] || 0) + 1;

        this.performanceData.queryTypes.set(queryType, typeData);
    }

    /**
     * Update channel performance metrics
     */
    updateChannelPerformance(channelId, performance) {
        if (!this.performanceData.channels.has(channelId)) {
            this.performanceData.channels.set(channelId, {
                count: 0,
                totalResponseTime: 0,
                averageResponseTime: 0,
                queryTypes: new Set(),
                activeHours: new Set(),
                performance: 'good'
            });
        }

        const channelData = this.performanceData.channels.get(channelId);
        channelData.count++;
        channelData.totalResponseTime += performance.responseTime;
        channelData.averageResponseTime = channelData.totalResponseTime / channelData.count;
        channelData.queryTypes.add(performance.queryType);

        // Track active hours
        const hour = new Date(performance.startTime).getHours();
        channelData.activeHours.add(hour);

        // Update performance rating
        if (channelData.averageResponseTime > this.thresholds.verySlowQueryThreshold) {
            channelData.performance = 'poor';
        } else if (channelData.averageResponseTime > this.thresholds.slowQueryThreshold) {
            channelData.performance = 'fair';
        } else {
            channelData.performance = 'good';
        }

        this.performanceData.channels.set(channelId, channelData);
    }

    /**
     * Update time slot performance metrics
     */
    updateTimeSlotPerformance(startTime, performance) {
        const hour = new Date(startTime).getHours();
        const timeSlot = `${hour}:00-${hour + 1}:00`;

        if (!this.performanceData.timeSlots.has(timeSlot)) {
            this.performanceData.timeSlots.set(timeSlot, {
                count: 0,
                totalResponseTime: 0,
                averageResponseTime: 0,
                queryTypes: new Set(),
                channels: new Set()
            });
        }

        const slotData = this.performanceData.timeSlots.get(timeSlot);
        slotData.count++;
        slotData.totalResponseTime += performance.responseTime;
        slotData.averageResponseTime = slotData.totalResponseTime / slotData.count;
        slotData.queryTypes.add(performance.queryType);
        slotData.channels.add(performance.channelId);

        this.performanceData.timeSlots.set(timeSlot, slotData);
    }

    /**
     * Update pattern performance metrics
     */
    updatePatternPerformance(query, performance) {
        const pattern = this.extractQueryPattern(query);
        
        if (!this.performanceData.patterns.has(pattern)) {
            this.performanceData.patterns.set(pattern, {
                count: 0,
                totalResponseTime: 0,
                averageResponseTime: 0,
                queryTypes: new Set(),
                complexity: 0
            });
        }

        const patternData = this.performanceData.patterns.get(pattern);
        patternData.count++;
        patternData.totalResponseTime += performance.responseTime;
        patternData.averageResponseTime = patternData.totalResponseTime / patternData.count;
        patternData.queryTypes.add(performance.queryType);
        patternData.complexity = Math.max(patternData.complexity, performance.complexity || 1);

        this.performanceData.patterns.set(pattern, patternData);
    }

    /**
     * Extract query pattern for analysis
     */
    extractQueryPattern(query) {
        const lowerQuery = query.toLowerCase();
        
        // Extract key components
        const hasTicker = /\$[A-Z]{1,6}|\b[A-Z]{2,5}\b/.test(query);
        const hasPrice = /\b(price|quote|cost|trading)\b/.test(lowerQuery);
        const hasAnalysis = /\b(analysis|analyze|research|technical)\b/.test(lowerQuery);
        const hasNews = /\b(news|happened|why|earnings)\b/.test(lowerQuery);
        const hasComparison = /\b(compare|vs|versus|better)\b/.test(lowerQuery);
        const hasMarket = /\b(market|economy|sector|trend)\b/.test(lowerQuery);
        const hasRisk = /\b(risk|volatility|safe|dangerous)\b/.test(lowerQuery);

        // Build pattern string
        const components = [];
        if (hasTicker) components.push('ticker');
        if (hasPrice) components.push('price');
        if (hasAnalysis) components.push('analysis');
        if (hasNews) components.push('news');
        if (hasComparison) components.push('comparison');
        if (hasMarket) components.push('market');
        if (hasRisk) components.push('risk');

        return components.length > 0 ? components.join('-') : 'general';
    }

    /**
     * Update overall performance metrics
     */
    updateMetrics() {
        const queries = Array.from(this.performanceData.queries.values());
        
        if (queries.length === 0) return;

        // Calculate total queries
        this.metrics.totalQueries = queries.length;

        // Calculate average response time
        const totalResponseTime = queries.reduce((sum, q) => sum + q.responseTime, 0);
        this.metrics.averageResponseTime = totalResponseTime / queries.length;

        // Calculate cache hit rate
        const cacheHits = queries.filter(q => q.cacheHit).length;
        this.metrics.cacheHitRate = cacheHits / queries.length;

        // Calculate batch efficiency
        const batchOptimized = queries.filter(q => q.batchOptimized).length;
        this.metrics.batchEfficiency = batchOptimized / queries.length;

        // Calculate trading query performance
        this.calculateTradingQueryPerformance();

        // Update optimization opportunities
        this.updateOptimizationOpportunities();
    }

    /**
     * Calculate trading query performance metrics
     */
    calculateTradingQueryPerformance() {
        const tradingTypes = ['price', 'analysis', 'news', 'comparison', 'market', 'risk'];
        
        tradingTypes.forEach(type => {
            const typeData = this.performanceData.queryTypes.get(type);
            if (typeData) {
                this.metrics.tradingQueryPerformance[type] = {
                    count: typeData.count,
                    averageResponseTime: typeData.averageResponseTime,
                    cacheHitRate: typeData.cacheHits / typeData.count,
                    batchOptimizationRate: typeData.batchOptimizations / typeData.count,
                    errorRate: typeData.errors / typeData.count,
                    performance: this.assessQueryTypePerformance(typeData)
                };
            }
        });
    }

    /**
     * Assess query type performance
     */
    assessQueryTypePerformance(typeData) {
        if (typeData.averageResponseTime > this.thresholds.verySlowQueryThreshold) return 'poor';
        if (typeData.averageResponseTime > this.thresholds.slowQueryThreshold) return 'fair';
        if (typeData.averageResponseTime <= this.thresholds.responseTimeTarget) return 'excellent';
        return 'good';
    }

    /**
     * Update optimization opportunities
     */
    updateOptimizationOpportunities() {
        this.recommendations = {
            caching: [],
            batching: [],
            queryOptimization: [],
            systemOptimization: []
        };

        // Analyze caching opportunities
        this.analyzeCachingOpportunities();

        // Analyze batching opportunities
        this.analyzeBatchingOpportunities();

        // Analyze query optimization opportunities
        this.analyzeQueryOptimizationOpportunities();

        // Analyze system optimization opportunities
        this.analyzeSystemOptimizationOpportunities();
    }

    /**
     * Analyze caching opportunities
     */
    analyzeCachingOpportunities() {
        const patterns = Array.from(this.performanceData.patterns.entries());
        
        patterns.forEach(([pattern, data]) => {
            if (data.count > 5 && data.averageResponseTime > this.thresholds.slowQueryThreshold) {
                this.recommendations.caching.push({
                    type: 'pattern',
                    pattern,
                    reason: `Frequent pattern (${data.count} times) with slow response (${data.averageResponseTime}ms)`,
                    impact: 'high',
                    implementation: 'Add pattern-based caching'
                });
            }
        });

        // Analyze query types with low cache hit rates
        const queryTypes = Array.from(this.performanceData.queryTypes.entries());
        queryTypes.forEach(([type, data]) => {
            const cacheHitRate = data.cacheHits / data.count;
            if (cacheHitRate < this.thresholds.cacheHitRateTarget && data.count > 10) {
                this.recommendations.caching.push({
                    type: 'queryType',
                    queryType: type,
                    reason: `Low cache hit rate (${(cacheHitRate * 100).toFixed(1)}%) for ${type} queries`,
                    impact: 'medium',
                    implementation: 'Optimize cache keys and TTL for query type'
                });
            }
        });
    }

    /**
     * Analyze batching opportunities
     */
    analyzeBatchingOpportunities() {
        const queryTypes = Array.from(this.performanceData.queryTypes.entries());
        
        queryTypes.forEach(([type, data]) => {
            const batchOptimizationRate = data.batchOptimizations / data.count;
            if (batchOptimizationRate < this.thresholds.batchEfficiencyTarget && data.count > 10) {
                this.recommendations.batching.push({
                    type: 'queryType',
                    queryType: type,
                    reason: `Low batch optimization rate (${(batchOptimizationRate * 100).toFixed(1)}%) for ${type} queries`,
                    impact: 'medium',
                    implementation: 'Improve similarity detection for query type'
                });
            }
        });

        // Analyze time slots with high query volume
        const timeSlots = Array.from(this.performanceData.timeSlots.entries());
        timeSlots.forEach(([slot, data]) => {
            if (data.count > 20 && data.averageResponseTime > this.thresholds.slowQueryThreshold) {
                this.recommendations.batching.push({
                    type: 'timeSlot',
                    timeSlot: slot,
                    reason: `High query volume (${data.count}) during ${slot} with slow responses`,
                    impact: 'high',
                    implementation: 'Increase batch size during peak hours'
                });
            }
        });
    }

    /**
     * Analyze query optimization opportunities
     */
    analyzeQueryOptimizationOpportunities() {
        const patterns = Array.from(this.performanceData.patterns.entries());
        
        patterns.forEach(([pattern, data]) => {
            if (data.complexity > 3 && data.averageResponseTime > this.thresholds.slowQueryThreshold) {
                this.recommendations.queryOptimization.push({
                    type: 'complexity',
                    pattern,
                    reason: `Complex queries (complexity ${data.complexity}) with slow response (${data.averageResponseTime}ms)`,
                    impact: 'medium',
                    implementation: 'Simplify query processing or add complexity-based caching'
                });
            }
        });

        // Analyze error-prone query types
        const queryTypes = Array.from(this.performanceData.queryTypes.entries());
        queryTypes.forEach(([type, data]) => {
            const errorRate = data.errors / data.count;
            if (errorRate > 0.1 && data.count > 5) {
                this.recommendations.queryOptimization.push({
                    type: 'errorRate',
                    queryType: type,
                    reason: `High error rate (${(errorRate * 100).toFixed(1)}%) for ${type} queries`,
                    impact: 'high',
                    implementation: 'Improve error handling and validation for query type'
                });
            }
        });
    }

    /**
     * Analyze system optimization opportunities
     */
    analyzeSystemOptimizationOpportunities() {
        // Analyze overall performance
        if (this.metrics.averageResponseTime > this.thresholds.responseTimeTarget) {
            this.recommendations.systemOptimization.push({
                type: 'responseTime',
                reason: `Average response time (${this.metrics.averageResponseTime}ms) exceeds target (${this.thresholds.responseTimeTarget}ms)`,
                impact: 'high',
                implementation: 'Review system resources and optimize AI processing'
            });
        }

        // Analyze cache efficiency
        if (this.metrics.cacheHitRate < this.thresholds.cacheHitRateTarget) {
            this.recommendations.systemOptimization.push({
                type: 'cacheEfficiency',
                reason: `Cache hit rate (${(this.metrics.cacheHitRate * 100).toFixed(1)}%) below target (${this.thresholds.cacheHitRateTarget * 100}%)`,
                impact: 'medium',
                implementation: 'Review cache strategy and increase cache size'
            });
        }

        // Analyze batch efficiency
        if (this.metrics.batchEfficiency < this.thresholds.batchEfficiencyTarget) {
            this.recommendations.systemOptimization.push({
                type: 'batchEfficiency',
                reason: `Batch efficiency (${(this.metrics.batchEfficiency * 100).toFixed(1)}%) below target (${this.thresholds.batchEfficiencyTarget * 100}%)`,
                impact: 'medium',
                implementation: 'Optimize batching algorithms and similarity detection'
            });
        }
    }

    /**
     * Generate performance report
     */
    generatePerformanceReport() {
        const report = {
            timestamp: new Date().toISOString(),
            metrics: this.metrics,
            recommendations: this.recommendations,
            topPerformers: this.getTopPerformers(),
            performanceTrends: this.getPerformanceTrends()
        };

        logger.info('Query performance report generated', {
            totalQueries: report.metrics.totalQueries,
            averageResponseTime: Math.round(report.metrics.averageResponseTime),
            cacheHitRate: (report.metrics.cacheHitRate * 100).toFixed(1) + '%',
            batchEfficiency: (report.metrics.batchEfficiency * 100).toFixed(1) + '%',
            recommendationCount: Object.values(report.recommendations).flat().length
        });

        return report;
    }

    /**
     * Get top performing components
     */
    getTopPerformers() {
        const topPerformers = {
            queryTypes: [],
            channels: [],
            timeSlots: []
        };

        // Top performing query types
        const queryTypes = Array.from(this.performanceData.queryTypes.entries())
            .filter(([_, data]) => data.count >= 5)
            .sort((a, b) => a[1].averageResponseTime - b[1].averageResponseTime)
            .slice(0, 3);

        topPerformers.queryTypes = queryTypes.map(([type, data]) => ({
            type,
            averageResponseTime: data.averageResponseTime,
            count: data.count
        }));

        // Top performing channels
        const channels = Array.from(this.performanceData.channels.entries())
            .filter(([_, data]) => data.count >= 5)
            .sort((a, b) => a[1].averageResponseTime - b[1].averageResponseTime)
            .slice(0, 3);

        topPerformers.channels = channels.map(([channel, data]) => ({
            channel,
            averageResponseTime: data.averageResponseTime,
            count: data.count,
            performance: data.performance
        }));

        // Top performing time slots
        const timeSlots = Array.from(this.performanceData.timeSlots.entries())
            .filter(([_, data]) => data.count >= 10)
            .sort((a, b) => a[1].averageResponseTime - b[1].averageResponseTime)
            .slice(0, 3);

        topPerformers.timeSlots = timeSlots.map(([slot, data]) => ({
            slot,
            averageResponseTime: data.averageResponseTime,
            count: data.count
        }));

        return topPerformers;
    }

    /**
     * Get performance trends
     */
    getPerformanceTrends() {
        // This would analyze performance over time
        // For now, return basic trend data
        return {
            responseTimeTrend: 'stable',
            cacheHitRateTrend: 'stable',
            batchEfficiencyTrend: 'stable',
            queryVolumeTrend: 'stable'
        };
    }

    /**
     * Get current performance status
     */
    getPerformanceStatus() {
        return {
            metrics: this.metrics,
            recommendations: this.recommendations,
            lastUpdate: new Date().toISOString()
        };
    }

    /**
     * Get performance data for specific query type
     */
    getQueryTypePerformance(queryType) {
        return this.performanceData.queryTypes.get(queryType) || null;
    }

    /**
     * Get performance data for specific channel
     */
    getChannelPerformance(channelId) {
        return this.performanceData.channels.get(channelId) || null;
    }

    /**
     * Maintain performance data size
     */
    maintainPerformanceDataSize() {
        const maxQueries = 10000;
        const maxPatterns = 1000;

        // Clean up old queries
        if (this.performanceData.queries.size > maxQueries) {
            const queries = Array.from(this.performanceData.queries.entries());
            const sortedQueries = queries.sort((a, b) => a[1].timestamp - b[1].timestamp);
            const toRemove = sortedQueries.slice(0, this.performanceData.queries.size - maxQueries);
            
            toRemove.forEach(([key, _]) => {
                this.performanceData.queries.delete(key);
            });
        }

        // Clean up old patterns
        if (this.performanceData.patterns.size > maxPatterns) {
            const patterns = Array.from(this.performanceData.patterns.entries());
            const sortedPatterns = patterns.sort((a, b) => a[1].count - b[1].count);
            const toRemove = sortedPatterns.slice(0, this.performanceData.patterns.size - maxPatterns);
            
            toRemove.forEach(([key, _]) => {
                this.performanceData.patterns.delete(key);
            });
        }
    }

    /**
     * Reset performance data
     */
    resetPerformanceData() {
        this.performanceData.queries.clear();
        this.performanceData.queryTypes.clear();
        this.performanceData.channels.clear();
        this.performanceData.timeSlots.clear();
        this.performanceData.patterns.clear();
        
        this.metrics = {
            totalQueries: 0,
            averageResponseTime: 0,
            cacheHitRate: 0,
            batchEfficiency: 0,
            tradingQueryPerformance: {},
            optimizationOpportunities: []
        };

        logger.info('Query performance data reset');
    }
}

module.exports = QueryPerformanceMonitor;
