const express = require('express');
const router = express.Router();
const { jwtAuth, requireRole } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams, paginationSchema, idParamSchema } = require('../middleware/validation');
const guardrailService = require('../services/guardrailService');
const { z } = require('zod');

const createRuleBodySchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  type: z.enum(['input', 'output', 'action', 'tool_call', 'resource_access']),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  condition: z.record(z.any()),
  action: z.enum(['allow', 'block', 'modify', 'flag']),
  modification_template: z.string().optional(),
  is_active: z.boolean().default(true),
  agent_id: z.string().uuid().nullable().optional(),
});

const updateRuleBodySchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  type: z.enum(['input', 'output', 'action', 'tool_call', 'resource_access']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  condition: z.record(z.any()).optional(),
  action: z.enum(['allow', 'block', 'modify', 'flag']).optional(),
  modification_template: z.string().optional(),
  is_active: z.boolean().optional(),
  agent_id: z.string().uuid().nullable().optional(),
});

const listRulesQuerySchema = paginationSchema.extend({
  agent_id: z.string().uuid().optional(),
  type: z.enum(['input', 'output', 'action', 'tool_call', 'resource_access']).optional(),
  is_active: z.preprocess((val) => {
    if (val === 'true') return true;
    if (val === 'false') return false;
    return val;
  }, z.boolean().optional()),
});

const toggleBodySchema = z.object({
  is_active: z.boolean(),
});

router.post(
  '/',
  jwtAuth,
  requireRole('admin', 'operator'),
  validateBody(createRuleBodySchema),
  (req, res, next) => {
    try {
      const rule = guardrailService.createRule(req.body);
      res.status(201).json({ success: true, data: rule });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/',
  jwtAuth,
  validateQuery(listRulesQuerySchema),
  (req, res, next) => {
    try {
      const result = guardrailService.listRules(req.query);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const rule = guardrailService.getRuleById(req.params.id);
      res.json({ success: true, data: rule });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/:id',
  jwtAuth,
  requireRole('admin', 'operator'),
  validateParams(idParamSchema),
  validateBody(updateRuleBodySchema),
  (req, res, next) => {
    try {
      const rule = guardrailService.updateRule(req.params.id, req.body);
      res.json({ success: true, data: rule });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  jwtAuth,
  requireRole('admin'),
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const result = guardrailService.deleteRule(req.params.id);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

// POST /guardrails/evaluate - Evaluate content against guardrail rules
router.post(
  '/evaluate',
  jwtAuth,
  async (req, res, next) => {
    try {
      const { content, agent_id, type } = req.body;
      if (!content) {
        return res.status(400).json({
          success: false,
          error: { message: 'content is required', statusCode: 400 },
        });
      }
      const result = guardrailService.evaluateAgainstRules(agent_id || null, {
        [type === 'input' ? 'input' : 'output']: content,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/toggle',
  jwtAuth,
  requireRole('admin', 'operator'),
  validateParams(idParamSchema),
  validateBody(toggleBodySchema),
  (req, res, next) => {
    try {
      const rule = guardrailService.toggleRule(req.params.id, req.body.is_active);
      res.json({ success: true, data: rule });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
