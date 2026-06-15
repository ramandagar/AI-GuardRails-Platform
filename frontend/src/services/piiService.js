import api from './api';

export default {
  /**
   * Detect PII entities in text
   * @param {string} text - The text to scan
   * @returns {Promise<{entities: Array<{type: string, value: string, start: number, end: number, confidence: number}>, summary: Object}>}
   */
  detectPII(text) {
    return api.post('/pii/detect', { text });
  },

  /**
   * Redact PII from text using a specified strategy
   * @param {string} text - The text to redact
   * @param {'mask'|'hash'|'remove'|'replace'} strategy - Redaction strategy
   * @returns {Promise<{redacted_text: string, entities: Array, strategy: string}>}
   */
  redactPII(text, strategy = 'mask') {
    return api.post('/pii/redact', { text, strategy });
  },

  /**
   * Get supported PII categories
   * @returns {Promise<Array<{id: string, name: string, description: string, examples: string[]}>>}
   */
  getCategories() {
    return api.get('/pii/categories');
  },
};
