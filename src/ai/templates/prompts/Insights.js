/**
 * Get insights analysis prompt template
 * @param {Object} data - Template data
 * @returns {string} - Formatted prompt
 */
function useInsightsPrompt(data) {
    if (data.isTestContent) {
        return `You are analyzing a Discord chat history that appears to be test messages.

${data.chatHistory}

Please provide a brief, friendly analysis acknowledging that these are test messages, but still demonstrate the insights feature capabilities. Show what kind of analysis you would provide for real trading discussions.`;
    }

    return `You are an expert financial analyst and trading discussion moderator.

Please analyze the following Discord chat history from a trading/finance community and provide comprehensive insights.

${data.chatHistory}

Provide analysis including:
- Key themes and topics discussed
- Trading sentiment and market outlook
- Frequently mentioned tickers/assets
- Notable questions or concerns raised
- Market trends or events referenced
- Risk awareness and educational opportunities
- Community sentiment analysis

Keep the analysis professional, actionable, and focused on trading/investment insights. Always include appropriate risk disclaimers.
${this.baseGuidelines}`;
}

module.exports = { useInsightsPrompt };