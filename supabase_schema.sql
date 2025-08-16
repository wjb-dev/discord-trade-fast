-- Supabase Schema for AI Processing Logs
-- Run this in your Supabase SQL editor to create the necessary tables

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create ai_processing_logs table
CREATE TABLE IF NOT EXISTS ai_processing_logs (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    type VARCHAR(50) NOT NULL,
    queryId VARCHAR(100) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    query TEXT,
    channelId VARCHAR(100),
    messageId VARCHAR(100),
    context JSONB,
    chatContext JSONB,
    workflowId VARCHAR(100),
    strategy VARCHAR(50),
    tools JSONB,
    toolName VARCHAR(100),
    toolType VARCHAR(100),
    args TEXT,
    executionTime INTEGER,
    success BOOLEAN,
    resultSize INTEGER,
    error TEXT,
    hop INTEGER,
    maxHops INTEGER,
    toolCallCount INTEGER,
    totalToolCalls INTEGER,
    successfulToolCalls INTEGER,
    failedToolCalls INTEGER,
    resultType VARCHAR(50),
    contentLength INTEGER,
    hasExpansion BOOLEAN,
    processingTime INTEGER,
    toolUsage JSONB,
    toolHops INTEGER,
    quality VARCHAR(20),
    stack TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_ai_logs_query_id ON ai_processing_logs(queryId);
CREATE INDEX IF NOT EXISTS idx_ai_logs_timestamp ON ai_processing_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_ai_logs_type ON ai_processing_logs(type);
CREATE INDEX IF NOT EXISTS idx_ai_logs_channel_id ON ai_processing_logs(channelId);
CREATE INDEX IF NOT EXISTS idx_ai_logs_success ON ai_processing_logs(success);
CREATE INDEX IF NOT EXISTS idx_ai_logs_tool_name ON ai_processing_logs(toolName);
CREATE INDEX IF NOT EXISTS idx_ai_logs_workflow_id ON ai_processing_logs(workflowId);

-- Create a partitioned table for better performance with large datasets
-- (Optional - uncomment if you expect very high volume)
-- CREATE TABLE ai_processing_logs_partitioned (
--     LIKE ai_processing_logs INCLUDING ALL
-- ) PARTITION BY RANGE (timestamp);

-- Create monthly partitions (example for 2024)
-- CREATE TABLE ai_processing_logs_2024_01 PARTITION OF ai_processing_logs_partitioned
--     FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
-- CREATE TABLE ai_processing_logs_2024_02 PARTITION OF ai_processing_logs_partitioned
--     FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');

-- Create views for common queries
CREATE OR REPLACE VIEW tool_usage_summary AS
SELECT 
    toolName,
    COUNT(*) as total_usage,
    COUNT(*) FILTER (WHERE success = true) as successful_usage,
    COUNT(*) FILTER (WHERE success = false) as failed_usage,
    AVG(executionTime) as avg_execution_time,
    MAX(executionTime) as max_execution_time,
    MIN(executionTime) as min_execution_time,
    AVG(resultSize) as avg_result_size
FROM ai_processing_logs 
WHERE type = 'tool_execution' 
GROUP BY toolName
ORDER BY total_usage DESC;

CREATE OR REPLACE VIEW query_performance_summary AS
SELECT 
    DATE_TRUNC('hour', timestamp) as hour,
    COUNT(*) as total_queries,
    COUNT(*) FILTER (WHERE success = true) as successful_queries,
    COUNT(*) FILTER (WHERE success = false) as failed_queries,
    AVG(processingTime) as avg_processing_time,
    AVG(toolHops) as avg_tool_hops,
    COUNT(DISTINCT channelId) as unique_channels
FROM ai_processing_logs 
WHERE type = 'query_completion'
GROUP BY DATE_TRUNC('hour', timestamp)
ORDER BY hour DESC;

-- Create function to cleanup old logs
CREATE OR REPLACE FUNCTION cleanup_old_logs(retention_days INTEGER DEFAULT 30)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM ai_processing_logs 
    WHERE timestamp < NOW() - INTERVAL '1 day' * retention_days;
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to get real-time statistics
CREATE OR REPLACE FUNCTION get_ai_stats(time_range INTERVAL DEFAULT INTERVAL '24 hours')
RETURNS TABLE(
    total_queries BIGINT,
    successful_queries BIGINT,
    failed_queries BIGINT,
    avg_processing_time NUMERIC,
    total_tool_executions BIGINT,
    unique_tools BIGINT,
    avg_tool_hops NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*) FILTER (WHERE type = 'query_completion') as total_queries,
        COUNT(*) FILTER (WHERE type = 'query_completion' AND success = true) as successful_queries,
        COUNT(*) FILTER (WHERE type = 'query_completion' AND success = false) as failed_queries,
        AVG(processingTime) FILTER (WHERE type = 'query_completion') as avg_processing_time,
        COUNT(*) FILTER (WHERE type = 'tool_execution') as total_tool_executions,
        COUNT(DISTINCT toolName) FILTER (WHERE type = 'tool_execution') as unique_tools,
        AVG(toolHops) FILTER (WHERE type = 'query_completion') as avg_tool_hops
    FROM ai_processing_logs 
    WHERE timestamp >= NOW() - time_range;
END;
$$ LANGUAGE plpgsql;

-- Enable Row Level Security (RLS)
ALTER TABLE ai_processing_logs ENABLE ROW LEVEL SECURITY;

-- Create policy for authenticated users to read their own logs
-- (Adjust this based on your authentication needs)
CREATE POLICY "Users can view logs" ON ai_processing_logs
    FOR SELECT USING (true);

-- Create policy for service role to insert logs
CREATE POLICY "Service can insert logs" ON ai_processing_logs
    FOR INSERT WITH CHECK (true);

-- Create policy for service role to update logs
CREATE POLICY "Service can update logs" ON ai_processing_logs
    FOR UPDATE USING (true);

-- Create policy for service role to delete logs
CREATE POLICY "Service can delete logs" ON ai_processing_logs
    FOR DELETE USING (true);

-- Grant necessary permissions
GRANT ALL ON ai_processing_logs TO authenticated;
GRANT ALL ON ai_processing_logs TO service_role;

-- Create a function to automatically cleanup old logs (runs daily)
-- You can set this up as a cron job in Supabase
CREATE OR REPLACE FUNCTION auto_cleanup_logs()
RETURNS void AS $$
BEGIN
    PERFORM cleanup_old_logs(30); -- Keep 30 days of logs
END;
$$ LANGUAGE plpgsql;

-- Optional: Create a materialized view for dashboard analytics
-- This can be refreshed periodically for better performance
CREATE MATERIALIZED VIEW IF NOT EXISTS ai_logs_dashboard AS
SELECT 
    DATE_TRUNC('day', timestamp) as date,
    type,
    COUNT(*) as count,
    AVG(executionTime) as avg_execution_time,
    AVG(processingTime) as avg_processing_time,
    COUNT(*) FILTER (WHERE success = true) as success_count,
    COUNT(*) FILTER (WHERE success = false) as failure_count
FROM ai_processing_logs
WHERE timestamp >= NOW() - INTERVAL '30 days'
GROUP BY DATE_TRUNC('day', timestamp), type
ORDER BY date DESC, type;

-- Create index on materialized view
CREATE INDEX IF NOT EXISTS idx_ai_logs_dashboard_date ON ai_logs_dashboard(date DESC);

-- Function to refresh materialized view
CREATE OR REPLACE FUNCTION refresh_ai_logs_dashboard()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW ai_logs_dashboard;
END;
$$ LANGUAGE plpgsql;
