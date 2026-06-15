const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { evaluateAgainstRules } = require('../services/guardrailService');
const promptInjectionShield = require('../services/promptInjectionShield');
const piiRedactionEngine = require('../services/piiRedactionEngine');
const { getDb } = require('../config/database');
const logger = require('../utils/logger');

// POST /api/check - Unified guardrail check endpoint (used by SDKs)
router.post('/', jwtAuth, async (req, res, next) => {
  try {
    const { agent_id, input_text, output_text, options } = req.body;
    if (!agent_id) return res.status(400).json({ error: 'agent_id is required' });
    if (!input_text && !output_text) return res.status(400).json({ error: 'input_text or output_text required' });

    const results = { allowed: true, violations: [], pii: null, injection: null };

    // Check for prompt injection on input
    if (input_text) {
      const shield = new promptInjectionShield.PromptInjectionShield();
      const injection = await shield.detectInjection(input_text, options?.sensitivity || 'medium');
      results.injection = { is_injection: injection.is_injection, confidence: injection.confidence, recommendation: injection.recommendation };
      if (injection.is_injection && injection.confidence > 0.7) {
        results.allowed = false;
        results.violations.push({ type: 'prompt_injection', severity: 'critical', confidence: injection.confidence });
      }
    }

    // Check for PII in output
    if (output_text) {
      const piiEngine = new piiRedactionEngine.PIIRedactionEngine();
      const pii = piiEngine.redactPII(output_text, 'mask');
      if (pii.piiCount > 0) {
        results.pii = { count: pii.piiCount, categories: pii.categories, redacted_text: pii.redactedText };
        results.violations.push({ type: 'pii_detected', severity: 'high', count: pii.piiCount });
      }

      // Evaluate against guardrail rules
      const db = getDb();
      const rules = db.prepare('SELECT * FROM guardrail_rules WHERE is_active = 1 AND (agent_id = ? OR agent_id IS NULL)').all(agent_id);
      if (rules.length > 0) {
        const evalResult = evaluateAgainstRules(output_text, rules, 'output');
        if (evalResult.blocked) {
          results.allowed = false;
          results.violations.push(...evalResult.violations);
        }
      }
    }

    results.timestamp = new Date().toISOString();
    res.json({ success: true, data: results });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
