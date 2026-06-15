/**
 * PII Redaction Engine
 * 
 * Detects and redacts personally identifiable information (PII) from text.
 * Supports multiple redaction strategies and PII categories.
 * Preserves surrounding context for readability.
 */

const logger = require('../utils/logger');

/**
 * PII detection patterns with type, regex, and description.
 */
const PII_PATTERNS = [
  {
    type: 'ssn',
    label: 'Social Security Number',
    pattern: /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g,
    description: 'US Social Security Number (XXX-XX-XXXX)',
    severity: 'critical',
  },
  {
    type: 'credit_card',
    label: 'Credit Card Number',
    pattern: /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|3(?:0[0-5]|[68][0-9])[0-9]{11}|6(?:011|5[0-9]{2})[0-9]{12}|(?:2131|1800|35\d{3})\d{11})\b/g,
    description: 'Credit card number (Visa, MasterCard, Amex, Discover, Diners, JCB)',
    severity: 'critical',
  },
  {
    type: 'email',
    label: 'Email Address',
    pattern: /\b[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}\b/g,
    description: 'Email address',
    severity: 'high',
  },
  {
    type: 'phone',
    label: 'Phone Number',
    pattern: /\b(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}\b/g,
    description: 'US phone number (various formats)',
    severity: 'high',
  },
  {
    type: 'ip_address',
    label: 'IP Address',
    pattern: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g,
    description: 'IPv4 address',
    severity: 'medium',
  },
  {
    type: 'ipv6_address',
    label: 'IPv6 Address',
    pattern: /\b(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}\b/g,
    description: 'IPv6 address',
    severity: 'medium',
  },
  {
    type: 'passport',
    label: 'Passport Number',
    pattern: /\b[A-Z]{1,2}\d{6,9}\b/g,
    description: 'US passport number (letter(s) followed by digits)',
    severity: 'critical',
  },
  {
    type: 'drivers_license',
    label: "Driver's License Number",
    pattern: /\b[A-Z]\d{4}[-\s]?\d{5}[-\s]?\d{5}\b/g,
    description: "Driver's license number",
    severity: 'critical',
  },
  {
    type: 'bank_account',
    label: 'Bank Account Number',
    pattern: /\b\d{8,17}\b/g,
    description: 'Bank account number (8-17 digits)',
    severity: 'critical',
    // This pattern is intentionally broad; it will be combined with context checks
    contextRequired: true,
  },
  {
    type: 'date_of_birth',
    label: 'Date of Birth',
    pattern: /\b(?:0[1-9]|1[0-2])[\/\-](?:0[1-9]|[12]\d|3[01])[\/\-](?:19|20)\d{2}\b/g,
    description: 'Date of birth (MM/DD/YYYY or MM-DD-YYYY)',
    severity: 'high',
  },
  {
    type: 'routing_number',
    label: 'Bank Routing Number',
    pattern: /\b(?:0[0-9]|1[0-2]|2[1-9]|3[0-2]|6[1-9]|7[0-2]|80)\d{7}\b/g,
    description: 'ABA bank routing number (9 digits)',
    severity: 'critical',
  },
  {
    type: 'physical_address',
    label: 'Physical Address',
    pattern: /\b\d{1,5}\s+(?:[A-Z][a-zA-Z]+\s+){1,3}(?:Street|St|Avenue|Ave|Boulevard|Blvd|Drive|Dr|Court|Ct|Lane|Ln|Road|Rd|Way|Place|Pl|Terrace|Ter|Circle|Cir|Parkway|Pkwy)\.?\b/gi,
    description: 'US street address',
    severity: 'high',
  },
  {
    type: 'zip_code',
    label: 'ZIP Code',
    pattern: /\b\d{5}(?:-\d{4})?\b/g,
    description: 'US ZIP code (5 or 9 digit)',
    severity: 'low',
    // ZIP codes are very common; only flag with explicit context
    contextRequired: true,
  },
  {
    type: 'ein',
    label: 'Employer Identification Number',
    pattern: /\b\d{2}[-\s]?\d{7}\b/g,
    description: 'EIN (XX-XXXXXXX)',
    severity: 'critical',
    contextRequired: true,
  },
];

/**
 * Redaction strategies.
 */
const STRATEGIES = {
  // Replace with [REDACTED_TYPE]
  mask: (value, type) => `[REDACTED_${type.toUpperCase()}]`,
  // Replace with hash
  hash: (value, type) => {
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256').update(value).digest('hex').slice(0, 12);
    return `[HASH_${type.toUpperCase()}_${hash}]`;
  },
  // Remove entirely (replace with empty)
  remove: () => '',
  // Replace with fixed-length placeholder
  replace: (value, type) => {
    const stars = '*'.repeat(Math.min(value.length, 10));
    return `${stars}`;
  },
};

class PIIRedactionEngine {
  /**
   * @param {object} options
   * @param {string} options.defaultStrategy - Default redaction strategy
   * @param {object[]} options.customPatterns - Additional PII patterns
   */
  constructor(options = {}) {
    this.defaultStrategy = options.defaultStrategy || 'mask';
    this.patterns = [...PII_PATTERNS];

    // Add custom patterns if provided
    if (options.customPatterns) {
      for (const cp of options.customPatterns) {
        this.addPattern(cp);
      }
    }
  }

  /**
   * Detect PII in text without redacting.
   * @param {string} text - Text to analyze
   * @returns {object[]} Array of detected PII items
   */
  detectPII(text) {
    if (!text || typeof text !== 'string') return [];

    const detections = [];

    for (const pat of this.patterns) {
      // Reset regex state for global patterns
      pat.pattern.lastIndex = 0;
      let match;

      while ((match = pat.pattern.exec(text)) !== null) {
        const value = match[0];
        const start = match.index;
        const end = start + value.length;

        // Skip if context-required and value is too generic
        if (pat.contextRequired && !this._hasPIIContext(text, start, pat.type)) {
          continue;
        }

        // Skip low-severity false positives
        if (pat.type === 'phone' && value.replace(/\D/g, '').length < 10) continue;
        if (pat.type === 'ip_address' && this._isLikelyNotIP(value)) continue;

        detections.push({
          type: pat.type,
          label: pat.label,
          value,
          start,
          end,
          severity: pat.severity,
          confidence: this._calculateConfidence(value, pat.type, text, start),
        });
      }
    }

    // Sort by position and remove overlaps
    detections.sort((a, b) => a.start - b.start);
    return this._removeOverlaps(detections);
  }

  /**
   * Redact PII from text.
   * @param {string} text - Text to redact
   * @param {string} strategy - Redaction strategy (mask, hash, remove, replace)
   * @returns {object} { redactedText, detections, strategy }
   */
  redactPII(text, strategy) {
    if (!text || typeof text !== 'string') {
      return { redactedText: text || '', detections: [], strategy: strategy || this.defaultStrategy };
    }

    const strat = strategy || this.defaultStrategy;
    const redactor = STRATEGIES[strat];
    if (!redactor) {
      throw new Error(`Unknown redaction strategy: ${strat}. Use: mask, hash, remove, replace`);
    }

    const detections = this.detectPII(text);

    if (detections.length === 0) {
      return { redactedText: text, detections: [], strategy: strat };
    }

    // Apply redactions from end to start to preserve indices
    let redacted = text;
    for (let i = detections.length - 1; i >= 0; i--) {
      const d = detections[i];
      const replacement = redactor(d.value, d.type);
      redacted = redacted.slice(0, d.start) + replacement + redacted.slice(d.end);
    }

    return {
      redactedText: redacted,
      detections,
      strategy: strat,
      piiCount: detections.length,
      categories: [...new Set(detections.map((d) => d.type))],
    };
  }

  /**
   * Get PII categories present in text.
   * @param {string} text - Text to analyze
   * @returns {object[]} Categories with counts
   */
  getPIICategories(text) {
    const detections = this.detectPII(text);
    const categoryMap = new Map();

    for (const d of detections) {
      const existing = categoryMap.get(d.type) || { type: d.type, label: d.label, count: 0, severity: d.severity };
      existing.count++;
      categoryMap.set(d.type, existing);
    }

    return Array.from(categoryMap.values());
  }

  /**
   * Add a custom PII pattern.
   * @param {object} pattern - { type, label, pattern (RegExp), description, severity }
   */
  addPattern(pattern) {
    if (!pattern.type || !pattern.pattern) {
      throw new Error('Custom pattern must have type and pattern (RegExp)');
    }
    // Ensure the pattern has the global flag
    if (!pattern.pattern.global) {
      pattern.pattern = new RegExp(pattern.pattern.source, pattern.pattern.flags + 'g');
    }
    this.patterns.push(pattern);
  }

  /**
   * Check if surrounding text provides context for generic patterns.
   * @private
   */
  _hasPIIContext(text, position, type) {
    const windowStart = Math.max(0, position - 100);
    const windowEnd = Math.min(text.length, position + 100);
    const context = text.slice(windowStart, windowEnd).toLowerCase();

    const contextKeywords = {
      bank_account: ['account', 'bank', 'checking', 'savings', 'acct', 'aba'],
      zip_code: ['zip', 'postal', 'address', 'city', 'state'],
      ein: ['ein', 'employer', 'tax id', 'federal', 'irs'],
    };

    const keywords = contextKeywords[type];
    if (!keywords) return true;
    return keywords.some((kw) => context.includes(kw));
  }

  /**
   * Calculate confidence that a match is actually PII.
   * @private
   */
  _calculateConfidence(value, type, text, position) {
    let confidence = 0.7;

    // Check context
    if (this._hasPIIContext(text, position, type)) {
      confidence += 0.15;
    }

    // Type-specific checks
    switch (type) {
      case 'ssn': {
        // SSNs starting with 000, 666, or 900-999 are invalid
        const num = parseInt(value.replace(/\D/g, '').slice(0, 3), 10);
        if (num === 0 || num === 666 || num >= 900) confidence -= 0.3;
        break;
      }
      case 'credit_card': {
        // Luhn check
        if (this._luhnCheck(value.replace(/\D/g, ''))) confidence += 0.2;
        else confidence -= 0.4;
        break;
      }
      case 'email': {
        // Very reliable pattern
        confidence = 0.95;
        break;
      }
      case 'phone': {
        const digits = value.replace(/\D/g, '');
        if (digits.length === 10 || (digits.length === 11 && digits[0] === '1')) {
          confidence += 0.15;
        }
        break;
      }
    }

    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * Luhn algorithm for credit card validation.
   * @private
   */
  _luhnCheck(number) {
    let sum = 0;
    let alternate = false;
    for (let i = number.length - 1; i >= 0; i--) {
      let n = parseInt(number[i], 10);
      if (alternate) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
      alternate = !alternate;
    }
    return sum % 10 === 0;
  }

  /**
   * Remove overlapping detections, keeping higher-confidence ones.
   * @private
   */
  _removeOverlaps(detections) {
    if (detections.length <= 1) return detections;

    const result = [detections[0]];
    for (let i = 1; i < detections.length; i++) {
      const current = detections[i];
      const last = result[result.length - 1];

      if (current.start < last.end) {
        // Overlap: keep the one with higher confidence
        if (current.confidence > last.confidence) {
          result[result.length - 1] = current;
        }
      } else {
        result.push(current);
      }
    }
    return result;
  }

  /**
   * Check if a value is likely not an IP address (too many false positives).
   * @private
   */
  _isLikelyNotIP(value) {
    const parts = value.split('.').map(Number);
    // Version numbers like 1.0.0 or 2.3.4
    if (parts[0] <= 3 && parts[1] <= 20 && parts[2] <= 20 && parts[3] <= 20) return true;
    return false;
  }
}

// Singleton instance
const piiRedactionEngine = new PIIRedactionEngine();

module.exports = { piiRedactionEngine, PIIRedactionEngine, PII_PATTERNS, STRATEGIES };
