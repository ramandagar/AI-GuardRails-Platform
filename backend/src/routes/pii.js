/**
 * PII Detection & Redaction Routes
 * 
 * API endpoints for detecting and redacting personally identifiable
 * information from text content.
 */

const express = require('express');
const router = express.Router();
const { piiRedactionEngine } = require('../services/piiRedactionEngine');
const { monitoringService } = require('../services/monitoringService');

/**
 * POST /api/pii/detect
 * Detect PII in text without redacting.
 * Body: { text }
 */
router.post('/detect', (req, res, next) => {
  try {
    const { text } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text field is required and must be a string' });
    }

    const detections = piiRedactionEngine.detectPII(text);

    // Publish monitoring event if PII found
    if (detections.length > 0) {
      monitoringService.publishEvent('guardrail_trigger', {
        guardrailType: 'pii_detection',
        piiCount: detections.length,
        categories: [...new Set(detections.map((d) => d.type))],
        userId: req.user?.userId,
      });
    }

    res.json({
      data: {
        detections,
        piiCount: detections.length,
        categories: [...new Set(detections.map((d) => d.type))],
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/pii/redact
 * Redact PII from text.
 * Body: { text, strategy? (mask|hash|remove|replace) }
 */
router.post('/redact', (req, res, next) => {
  try {
    const { text, strategy } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text field is required and must be a string' });
    }

    const validStrategies = ['mask', 'hash', 'remove', 'replace'];
    if (strategy && !validStrategies.includes(strategy)) {
      return res.status(400).json({
        error: `Invalid strategy. Must be one of: ${validStrategies.join(', ')}`,
      });
    }

    const result = piiRedactionEngine.redactPII(text, strategy);

    // Publish monitoring event if PII was redacted
    if (result.piiCount > 0) {
      monitoringService.publishEvent('guardrail_trigger', {
        guardrailType: 'pii_redaction',
        piiCount: result.piiCount,
        categories: result.categories,
        strategy: result.strategy,
        userId: req.user?.userId,
      });
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/pii/categories
 * List all supported PII categories.
 */
router.get('/categories', (req, res, next) => {
  try {
    const { PII_PATTERNS } = require('../services/piiRedactionEngine');
    const categories = PII_PATTERNS.map((p) => ({
      type: p.type,
      label: p.label,
      description: p.description,
      severity: p.severity,
    }));

    res.json({
      data: categories,
      total: categories.length,
      strategies: ['mask', 'hash', 'remove', 'replace'],
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
