const axios = require('axios');
const { z } = require('zod');
const { DynamicStructuredTool } = require('@langchain/core/tools');
const logger = require('../../../core/Logger');
const constants = require('../../../config/constants');


function buildWebSearchTool(opts = {}) {
    const endpoint = (opts.endpoint || process.env.TAVILY_BASE_URL || 'https://api.tavily.com/search').trim();
    const apiKey = (opts.apiKey || process.env.TAVILY_API_KEY || '').trim();
    const timeout = Number(opts.timeoutMs || constants.SERVICE_TIMEOUTS.WEB_SEARCH);
    const defaultMaxResults = Number(opts.defaultMaxResults || 5);

    const tool = new DynamicStructuredTool({
        name: 'web_search',
        description:
            'Use for fresh, general web info. Returns top results and an optional summary. Supports domain filters and recency.',
        schema: z.object({
            query: z.string().min(1, 'query is required'),
            max_results: z.number().int().min(1).max(10).optional().default(defaultMaxResults),
            search_depth: z.enum(['basic', 'advanced']).optional().default('basic'),
            include_domains: z.array(z.string()).optional(),
            exclude_domains: z.array(z.string()).optional(),
            days: z.number().int().min(1).max(365).optional(), // recency window
        }),
        // IMPORTANT: return a STRING; the caller will ensure ToolMessage.content is a string
        async func(input) {
            if (!apiKey) {
                logger.info('API key missing');
                return JSON.stringify({
                    error: 'missing_api_key',
                    detail: 'Set TAVILY_API_KEY env var to enable web_search.',
                });
            }
            try {
                const payload = {
                    api_key: apiKey,
                    query: input.query,
                    search_depth: input.search_depth ?? 'basic',
                    max_results: input.max_results ?? defaultMaxResults,
                    include_domains: input.include_domains,
                    exclude_domains: input.exclude_domains,
                    days: input.days,
                };

                logger.info("Web payload: ", JSON.stringify(payload));
                const res = await axios.post(endpoint, payload, { timeout });
                logger.info("Web payload: ", JSON.stringify(res.data));
                const data = res.data || {};

                const results = Array.isArray(data.results) ? data.results : [];
                const mapped = {
                    query: input.query,
                    summary: data.answer || data.summary || null,
                    results: results.slice(0, payload.max_results).map(r => ({
                        title: r.title,
                        url: r.url,
                        snippet: r.content?.slice(0, 300) || r.snippet || '',
                        score: r.score,
                        published: r.published_date || null,
                    })),
                    usage: {
                        depth: payload.search_depth,
                        max_results: payload.max_results,
                        filtered_by: {
                            include_domains: payload.include_domains || null,
                            exclude_domains: payload.exclude_domains || null,
                            days: payload.days || null,
                        },
                    },
                };

                return JSON.stringify(mapped);
            } catch (e) {
                return JSON.stringify({
                    error: 'web_search_failed',
                    message: e?.message || 'unknown_error',
                });
            }
        },
    });

    const tools = [tool];
    const toolsByName = {
        web_search: {
            name: 'web_search',
            func: async (args) => tool.func(args),
        },
    };

    return { tools, toolsByName };
}

module.exports = { buildWebSearchTool };
