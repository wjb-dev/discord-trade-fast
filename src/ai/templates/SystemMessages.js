const {useSystemMessage} = require("./system/v1.js");

class SystemMessages {
    constructor() {}
    /**
     * Get insights analysis prompt template
     * @param {Object} data - Template data
     * @returns {string} - Formatted prompt
     */
    getSystemMessage(data) {
        return useSystemMessage(data);
    }
}

module.exports = SystemMessages;
