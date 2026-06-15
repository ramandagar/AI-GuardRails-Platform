/**
 * Prompt Injection Routes
 * 
 * API endpoints for scanning text for prompt injection attempts,
 * listing detection patterns, and configuring detection settings.
 */

const express = require('express');
const router = express.Router();
const { promptInjectionShield } = require('../services/promptInjectionShield');
const { monitoringService } = require('../services/monitoringService');

/**
 * POST /api/prompt-injection/scan
 * Scan text for prompt injection attempts.
 * Body: { text, sensitivity? (low|medium|high|paranoid) }
 */
router.post('/scan', async (req, res, next) => {
  try {
    const { text, sensitivity } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text field is required and must be a string' });
    }

    const result = await promptInjectionShield.detectInjection(text, sensitivity);

    // Publish monitoring event if injection detected
    if (result.isInjection) {
      monitoringService.publishEvent('guardrail_trigger', {
        guardrailType: 'prompt_injection',
        confidence: result.confidence,
        categories: result.categories,
        sensitivity: result.sensitivity,
        userId: req.user?.userId,
      });
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/prompt-injection/patterns
 * List all detection patterns.
 */
router.get('/patterns', (req, res, next) => {
  try {
    const patterns = promptInjectionShield.getPatterns();
    res.json({
      data: patterns,
      total: patterns.length,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/prompt-injection/config
 * Update detection sensitivity settings.
 * Body: { sensitivity?, enableMLDetection? }
 */
router.put('/config', (req, res, next) => {
  try {
    const { sensitivity, enableMLDetection } = req.body;

    if (sensitivity && !['low', 'medium', 'high', 'paranoid'].includes(sensitivity)) {
      return res.status(400).json({
        error: 'Invalid sensitivity level. Must be: low, medium, high, or paranoid',
      });
    }

    promptInjectionShield.configure({ sensitivity, enableMLDetection });

    res.json({
      data: {
        message: 'Configuration updated',
        currentConfig: {
          sensitivity: promptInjectionShield.defaultSensitivity,
          enableMLDetection: promptInjectionShield.enableMLDetection,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
