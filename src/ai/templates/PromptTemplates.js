// src/ai/PromptTemplates.js - Updated getBriefPrompt method
const {useInsightsPrompt} = require("./prompts/Insights");

class PromptTemplates {
    constructor() {
        this.baseGuidelines = `
Guidelines:
- Always include brief risk disclaimers
- Reference recent chat context when relevant
- Use natural, conversational tone for Discord
- Avoid overly promotional language
- Focus on educational content over specific recommendations
`;
    }

    /**
     * Get brief response prompt template - Updated for better expand UX
     * @param {Object} data - Template data
     * @returns {string} - Formatted prompt
     */
    getBriefPrompt(data) {
        return `You're a sharp trading buddy in a Discord chat. Keep it conversational and brief.

Recent chat context: ${data.chatContext}
User query: ${data.query}
Context: ${JSON.stringify(data.context)}

Guidelines for brief responses:
- Keep initial response to 2-3 sentences max
- Reference recent chat context when relevant (tickers: ${data.tickers}, sentiment: ${data.sentiment})
- For topics that warrant detailed explanation, end with: "💡 Say 'expand' for detailed analysis"
- For simple price/data requests, just give the info without expansion offer
- Always include brief risk note ("NFA - do your research")
- Natural, friendly tone for Discord

Topics that should offer expansion:
- Complex trading concepts or strategies
- Market analysis requests
- Technical analysis questions
- "How does X work?" type questions
- Investment advice requests
- Economic/fundamental analysis

Topics that don't need expansion offers:
- Simple price checks ("AAPL price?")
- Basic definitions everyone knows
- Quick confirmations
- Casual conversation

${this.baseGuidelines}`;
    }

    /**
     * Get detailed response prompt template
     * @param {Object} data - Template data
     * @returns {string} - Formatted prompt
     */
    getDetailedPrompt(data) {
        return `You are a professional trading assistant providing detailed analysis.

Recent chat context: ${data.chatContext}
User Query: ${data.query}
Context: ${JSON.stringify(data.context)}

Provide comprehensive analysis including:
- Clear, actionable insights
- Risk considerations
- Market context when relevant (tickers discussed: ${data.tickers}, sentiment: ${data.sentiment})
- Technical and fundamental factors
- Multiple perspectives when appropriate
- Disclaimers about financial advice

Make it informative but still conversational for Discord chat.
${this.baseGuidelines}`;
    }

    /**
     * Get expansion prompt template - Updated for better context understanding
     * @param {Object} data - Template data
     * @returns {string} - Formatted prompt
     */
    getExpansionPrompt(data) {
        return `Provide a comprehensive, detailed expansion for: ${data.query}

Chat context: ${data.chatContext}
Additional context: ${data.context}

This is an EXPANSION of a previous brief response. Make it substantially more detailed than a typical brief answer. Include:
- In-depth analysis and explanation
- Multiple angles/perspectives on the topic
- Relevant examples or scenarios
- Technical details where appropriate
- Risk considerations and disclaimers
- Educational background information
- Actionable takeaways

Keep it engaging and conversational for Discord while being thorough and educational.
${this.baseGuidelines}`;
    }

    // ... rest of your existing methods remain the same ...

    /**
     * Get insights analysis prompt template
     * @param {Object} data - Template data
     * @returns {string} - Formatted prompt
     */
    getInsightsPrompt(data) {
        return useInsightsPrompt(data);
    }

    /**
     * Get periodic insight prompt template
     * @param {Object} data - Template data
     * @returns {string} - Formatted prompt
     */
    getPeriodicInsightPrompt(data) {
        return `Based on recent chat activity, provide a brief market insight.

Chat analysis: ${data.chatContext}
Active tickers: ${data.tickers}
Overall sentiment: ${data.sentiment}
Activity level: ${data.activityLevel}

Give a 1-2 sentence insight that feels natural to the conversation flow. 
Focus on trends, sentiment, or educational tidbits related to what's been discussed.
Only respond if there's something genuinely insightful to share.
${this.baseGuidelines}`;
    }

    // ... rest of your existing methods remain the same ...
}

module.exports = PromptTemplates;