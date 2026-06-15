const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams, paginationSchema, idParamSchema } = require('../middleware/validation');
const executionService = require('../services/executionService');
const { z } = require('zod');

const createSessionBodySchema = z.object({
  agent_id: z.string().uuid(),
  input: z.string().min(1),
  metadata: z.record(z.any()).optional(),
});

const addStepBodySchema = z.object({
  step_type: z.enum(['thinking', 'tool_call', 'tool_result', 'output', 'decision']),
  content: z.string().optional(),
  tool_name: z.string().optional(),
  tool_input: z.any().optional(),
  tool_output: z.string().optional(),
  duration_ms: z.number().int().optional(),
});

const completeSessionBodySchema = z.object({
  output: z.string().min(1),
});

const failSessionBodySchema = z.object({
  error: z.string().min(1),
});

const listSessionsQuerySchema = paginationSchema.extend({
  agent_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  status: z.enum(['running', 'completed', 'failed', 'aborted']).optional(),
});

router.post(
  '/',
  jwtAuth,
  validateBody(createSessionBodySchema),
  (req, res, next) => {
    try {
      const session = executionService.createSession(
        req.body.agent_id,
        req.user.userId,
        req.body.input,
        req.body.metadata
      );
      res.status(201).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/',
  jwtAuth,
  validateQuery(listSessionsQuerySchema),
  (req, res, next) => {
    try {
      const result = executionService.listSessions(req.query);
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
      const session = executionService.getSessionById(req.params.id);
      const steps = executionService.getSessionSteps(req.params.id);
      res.json({ success: true, data: { ...session, steps } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/step',
  jwtAuth,
  validateParams(idParamSchema),
  validateBody(addStepBodySchema),
  (req, res, next) => {
    try {
      const result = executionService.addStep(req.params.id, req.body);
      if (result.blocked) {
        res.status(200).json({
          success: true,
          data: result.step,
          blocked: true,
          reason: result.reason,
        });
      } else {
        res.status(201).json({ success: true, data: result.step });
      }
    } catch (err) {
      next(err);
    }
  }
);

// POST /:id/steps - Alias for /:id/step
router.post(
  '/:id/steps',
  jwtAuth,
  validateParams(idParamSchema),
  validateBody(addStepBodySchema),
  (req, res, next) => {
    try {
      const result = executionService.addStep(req.params.id, req.body);
      if (result.blocked) {
        res.status(200).json({
          success: true,
          data: result.step,
          blocked: true,
          reason: result.reason,
        });
      } else {
        res.status(201).json({ success: true, data: result.step });
      }
    } catch (err) {
      next(err);
    }
  }
);

// GET /:id/steps - Get execution steps
router.get(
  '/:id/steps',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const steps = executionService.getSessionSteps(req.params.id);
      res.json({ success: true, data: steps });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/complete',
  jwtAuth,
  validateParams(idParamSchema),
  validateBody(completeSessionBodySchema),
  (req, res, next) => {
    try {
      const session = executionService.completeSession(req.params.id, req.body.output);
      res.json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/abort',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const session = executionService.abortSession(req.params.id);
      res.json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
