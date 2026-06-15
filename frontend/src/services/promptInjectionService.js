import api from './api';

export default {
  /**
   * Scan text for prompt injection patterns
   * @param {string} text - The text to scan
   * @param {'low'|'medium'|'high'|'paranoid'} sensitivity - Detection sensitivity
   * @returns {Promise<{is_injection: boolean, confidence: number, detected_patterns: Array, risk_level: string, details: string}>}
   */
  scanText(text, sensitivity = 'medium') {
    return api.post('/prompt-injection/scan', { text, sensitivity });
  },

  /**
   * Get available detection patterns
   * @returns {Promise<Array<{id: string, name: string, category: string, description: string, severity: string}>>}
   */
  getPatterns() {
    return api.get('/prompt-injection/patterns');
  },

  /**
   * Update prompt injection detection configuration
   * @param {Object} config
   * @param {string} config.sensitivity
   * @param {boolean} config.blockOnDetection
   * @param {string[]} config.customPatterns
   * @returns {Promise<Object>}
   */
  updateConfig(config) {
    return api.put('/prompt-injection/config', config);
  },
};
