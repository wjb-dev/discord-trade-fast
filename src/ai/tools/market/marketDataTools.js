// src/ai/tools/marketDataTools.js
const { DynamicStructuredTool } = require("@langchain/core/tools");
const { z } = require("zod");

/**
 * Build LangChain tools that wrap your MarketDataService endpoints.
 * @param {import('../../services/MarketDataService').MarketDataService} marketData
 */
function buildMarketDataTools(marketData) {
    const getPrice = new DynamicStructuredTool({
        name: "get_price",
        description:
            "Get the current price quote for a ticker (last, bid/ask, session OHLC, volume, % change). Use for quick snapshots.",
        schema: z.object({
            symbol: z.string().describe("Ticker symbol, e.g. 'AAPL', 'SPY', 'BTC-USD'"),
        }),
        func: async ({ symbol }) => {
            const data = await marketData.getPrice(symbol);
            return JSON.stringify(data);
        },
    });

    const getChange = new DynamicStructuredTool({
        name: "get_change",
        description:
            "Get the daily percent change vs previous close for a ticker. Returns a number (e.g., 1.92 for +1.92%).",
        schema: z.object({
            symbol: z.string().describe("Ticker symbol, e.g. 'AAPL'"),
        }),
        func: async ({ symbol }) => {
            const data = await marketData.getChange(symbol);
            return JSON.stringify(data);
        },
    });

    const getBars = new DynamicStructuredTool({
        name: "get_bars",
        description:
            "Get recent daily OHLCV bars for one or more lookbacks (days). Good for simple charts or light analysis.",
        schema: z.object({
            symbol: z.string().describe("Ticker symbol, e.g. 'AAPL', 'SPY'"),
            days: z
                .string()
                .optional()
                .default("7,30,90")
                .describe("Comma-separated lookbacks in days, e.g. '7,30,90'"),
        }),
        func: async ({ symbol, days = "7,30,90" }) => {
            const data = await marketData.getBars(symbol, days);
            return JSON.stringify(data);
        },
    });

    const getLevels = new DynamicStructuredTool({
        name: "get_levels",
        description:
            "Get aggregated support/resistance levels using swing detection and ATR-tolerant clustering. Returns levels + meta.",
        schema: z.object({
            symbol: z.string().describe("Ticker symbol, e.g. 'AAPL'"),
            days: z
                .string()
                .optional()
                .default("7,30,90")
                .describe("Comma-separated lookbacks used for aggregation."),
            maxLevels: z
                .number()
                .int()
                .min(1)
                .max(30)
                .optional()
                .default(10)
                .describe("Max number of levels to return."),
            swingWindow: z
                .number()
                .int()
                .min(1)
                .max(5)
                .optional()
                .default(2)
                .describe("Fractal window size for swing highs/lows."),
            toleranceFactor: z
                .number()
                .min(0.1)
                .max(2.0)
                .optional()
                .default(0.5)
                .describe("Clustering tolerance multiplier on ATR."),
        }),
        func: async ({ symbol, days = "7,30,90", maxLevels = 10, swingWindow = 2, toleranceFactor = 0.5 }) => {
            const data = await marketData.getLevels(symbol, {
                days,
                maxLevels,
                swingWindow,
                toleranceFactor,
            });
            return JSON.stringify(data);
        },
    });

    const getComprehensiveData = new DynamicStructuredTool({
        name: "get_comprehensive_data",
        description:
            "Fetch price snapshot and aggregated S/R levels together for a symbol. Useful for a single-pass analysis.",
        schema: z.object({
            symbol: z.string().describe("Ticker symbol, e.g. 'AAPL'"),
        }),
        func: async ({ symbol }) => {
            const data = await marketData.getComprehensiveData(symbol);
            return JSON.stringify(data);
        },
    });

    const tools = [getPrice, getChange, getBars, getLevels, getComprehensiveData];

    // Handy name lookup for manual tool-call handling
    const toolsByName = Object.fromEntries(tools.map((t) => [t.name, t]));

    return { tools, toolsByName };
}

module.exports = { buildMarketDataTools };
