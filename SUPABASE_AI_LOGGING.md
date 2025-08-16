# Supabase AI Processing Logging

This document describes the Supabase integration for AI processing logs in the Discord Trading Bot.

## Overview

The Supabase AI logging system provides:
- **Real-time logging** of all AI processing activities
- **Structured data storage** in PostgreSQL for better analytics
- **Real-time subscriptions** for live monitoring
- **Advanced querying** and analytics capabilities
- **Automatic cleanup** and retention management
- **Performance optimization** with indexes and materialized views

## Why Supabase Over MongoDB?

### **Advantages:**
1. **PostgreSQL Database** - ACID-compliant, better for complex queries
2. **Real-time Features** - Built-in subscriptions for live monitoring
3. **SQL Interface** - Familiar query language for analytics
4. **Built-in Dashboard** - Easy data visualization
5. **Better Performance** - Optimized for time-series data
6. **Row Level Security** - Better access control
7. **Automatic Backups** - Less maintenance overhead

### **Perfect For:**
- AI processing logs (time-series data)
- Complex analytics and reporting
- Real-time monitoring dashboards
- Structured, consistent data

## Setup Instructions

### 1. Install Dependencies

```bash
npm install @supabase/supabase-js
```

### 2. Environment Variables

Add these to your `.env` file:

```bash
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# AI Logging Configuration
ENABLE_SUPABASE_LOGGING=true
SUPABASE_BATCH_SIZE=10
SUPABASE_BATCH_TIMEOUT=5000
SUPABASE_RETENTION_DAYS=30

# Performance Configuration
SUPABASE_MAX_POOL_SIZE=10
SUPABASE_CONNECTION_TIMEOUT=5000
SUPABASE_QUERY_TIMEOUT=30000

# Feature Flags
SUPABASE_ENABLE_RLS=true
SUPABASE_ENABLE_REALTIME=true
SUPABASE_ENABLE_PARTITIONING=false
SUPABASE_ENABLE_MATERIALIZED_VIEWS=true
```

### 3. Database Schema

Run the SQL schema in your Supabase SQL editor:

```sql
-- Copy and paste the contents of supabase_schema.sql
-- This creates tables, indexes, views, and functions
```

### 4. Integration

Update your TradingBot initialization:

```javascript
const SupabaseService = require('./src/core/SupabaseService');
const AILoggingService = require('./src/core/AILoggingService');

// Initialize Supabase service
const supabaseService = new SupabaseService();
await supabaseService.testConnection();

// Initialize AI logging service
const aiLoggingService = new AILoggingService(supabaseService);

// Pass to TradingBot
const tradingBot = new TradingBot({
    supabaseService,
    // ... other dependencies
});
```

## Architecture

### **Components:**

1. **SupabaseService** - Database connection and operations
2. **AILoggingService** - AI processing log management
3. **SupabaseConfig** - Configuration management
4. **AIProcessor** - Integration with AI processing pipeline

### **Data Flow:**

```
AI Processing → AILoggingService → Buffer → SupabaseService → PostgreSQL
                ↓
            Real-time Updates → Dashboard/Monitoring
```

## Features

### **Log Types:**

1. **query_start** - When AI query processing begins
2. **tool_workflow_planning** - Tool workflow planning
3. **tool_execution** - Individual tool execution
4. **tool_calling_loop** - Multi-hop tool usage
5. **query_completion** - Query completion summary
6. **error** - Error logging

### **Real-time Capabilities:**

- Live log streaming
- Real-time dashboards
- Instant notifications
- Live monitoring

### **Analytics Features:**

- Tool usage statistics
- Performance metrics
- Success/failure rates
- Time-based analysis
- Channel-specific insights

## Usage Examples

### **Basic Logging:**

```javascript
// Log query start
await aiLoggingService.logQueryStart({
    queryId: 'query_123',
    query: 'Get AAPL stock price',
    channelId: 'channel_456',
    messageId: 'msg_789'
});

// Log tool execution
await aiLoggingService.logToolExecution({
    queryId: 'query_123',
    toolName: 'get_quote',
    success: true,
    executionTime: 150
});
```

### **Getting Statistics:**

```javascript
// Get 24-hour statistics
const stats = await aiLoggingService.getStatistics('24h');
console.log('Total queries:', stats.completionStats.totalQueries);
console.log('Success rate:', stats.completionStats.successfulQueries / stats.completionStats.totalQueries);
```

### **Searching Logs:**

```javascript
// Search for specific query
const logs = await aiLoggingService.searchLogs({
    queryId: 'query_123',
    type: 'tool_execution',
    limit: 50
});
```

### **Real-time Monitoring:**

```javascript
// Subscribe to real-time updates
const subscription = aiLoggingService.subscribeToLogs((payload) => {
    console.log('New log:', payload.new);
});
```

## Dashboard and Analytics

### **Built-in Views:**

1. **tool_usage_summary** - Tool usage statistics
2. **query_performance_summary** - Hourly performance metrics
3. **ai_logs_dashboard** - Materialized view for dashboards

### **Custom Queries:**

```sql
-- Get tool success rates
SELECT 
    toolName,
    COUNT(*) as total_usage,
    ROUND(
        COUNT(*) FILTER (WHERE success = true) * 100.0 / COUNT(*), 2
    ) as success_rate
FROM ai_processing_logs 
WHERE type = 'tool_execution'
GROUP BY toolName
ORDER BY success_rate DESC;

-- Get performance trends
SELECT 
    DATE_TRUNC('hour', timestamp) as hour,
    AVG(processingTime) as avg_time,
    COUNT(*) as query_count
FROM ai_processing_logs 
WHERE type = 'query_completion'
GROUP BY hour
ORDER BY hour DESC
LIMIT 24;
```

## Performance Optimization

### **Indexes:**
- Query ID lookup
- Timestamp sorting
- Type filtering
- Channel filtering
- Success status

### **Partitioning:**
- Optional monthly partitioning
- Better performance for large datasets
- Easier maintenance

### **Materialized Views:**
- Pre-computed aggregations
- Faster dashboard queries
- Periodic refresh

## Monitoring and Maintenance

### **Health Checks:**

```javascript
const health = await supabaseService.healthCheck();
console.log('Status:', health.status);
```

### **Automatic Cleanup:**

```javascript
// Clean up logs older than 30 days
await aiLoggingService.cleanupOldLogs(30);
```

### **Performance Monitoring:**

```javascript
// Get connection status
const isConnected = supabaseService.isConnected();

// Test connection
await supabaseService.testConnection();
```

## Troubleshooting

### **Common Issues:**

1. **Connection Failed**
   - Check environment variables
   - Verify Supabase project status
   - Check network connectivity

2. **Authentication Errors**
   - Verify API keys
   - Check RLS policies
   - Ensure proper permissions

3. **Performance Issues**
   - Check database indexes
   - Monitor query performance
   - Consider partitioning for large datasets

### **Debug Mode:**

```bash
# Enable debug logging
SUPABASE_ENABLE_LOGGING=true
SUPABASE_ENABLE_METRICS=true
```

## Best Practices

### **Data Management:**
- Set appropriate retention periods
- Use batch processing for high volume
- Monitor storage usage
- Regular cleanup of old data

### **Performance:**
- Use appropriate batch sizes
- Monitor query performance
- Enable materialized views for dashboards
- Consider partitioning for large datasets

### **Security:**
- Use Row Level Security (RLS)
- Limit access with proper policies
- Monitor access patterns
- Regular security audits

## Migration from MongoDB

If migrating from MongoDB:

1. **Install Supabase dependencies**
2. **Set up environment variables**
3. **Run database schema**
4. **Update service initialization**
5. **Test with small datasets**
6. **Migrate existing data (if needed)**

## Support and Resources

- **Supabase Documentation**: https://supabase.com/docs
- **PostgreSQL Documentation**: https://www.postgresql.org/docs/
- **Real-time Features**: https://supabase.com/docs/guides/realtime
- **Row Level Security**: https://supabase.com/docs/guides/auth/row-level-security

## Conclusion

Supabase provides a robust, scalable solution for AI processing logs with:
- Better performance than MongoDB for structured data
- Real-time capabilities for live monitoring
- SQL interface for complex analytics
- Built-in dashboard and monitoring tools
- Automatic backups and maintenance

This integration will significantly improve your ability to monitor, analyze, and optimize your AI trading bot's performance.
