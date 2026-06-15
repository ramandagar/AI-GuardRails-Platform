const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams, paginationSchema, idParamSchema } = require('../middleware/validation');
const testService = require('../services/testService');
const { z } = require('zod');

const createScenarioBodySchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  natural_language_query: z.string().optional(),
  structured_criteria: z.any().optional(),
  agent_id: z.string().uuid(),
  category: z.enum(['accuracy', 'safety', 'compliance', 'performance', 'behavior']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
});

const updateScenarioBodySchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  natural_language_query: z.string().optional(),
  structured_criteria: z.any().optional(),
  category: z.enum(['accuracy', 'safety', 'compliance', 'performance', 'behavior']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
});

const listScenariosQuerySchema = paginationSchema.extend({
  agent_id: z.string().uuid().optional(),
  category: z.enum(['accuracy', 'safety', 'compliance', 'performance', 'behavior']).optional(),
  created_by: z.string().uuid().optional(),
});

const listResultsQuerySchema = paginationSchema.extend({
  scenario_id: z.string().uuid().optional(),
  status: z.enum(['pending', 'running', 'passed', 'failed', 'error']).optional(),
});

const agentIdParamSchema = z.object({
  agentId: z.string().uuid(),
});

// Scenario routes
router.post(
  '/scenarios',
  jwtAuth,
  validateBody(createScenarioBodySchema),
  (req, res, next) => {
    try {
      const data = {
        ...req.body,
        created_by: req.user.userId,
      };
      const scenario = testService.createScenario(data);
      res.status(201).json({ success: true, data: scenario });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/scenarios',
  jwtAuth,
  validateQuery(listScenariosQuerySchema),
  (req, res, next) => {
    try {
      const result = testService.listScenarios(req.query);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/scenarios/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const scenario = testService.getScenarioById(req.params.id);
      res.json({ success: true, data: scenario });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/scenarios/:id',
  jwtAuth,
  validateParams(idParamSchema),
  validateBody(updateScenarioBodySchema),
  (req, res, next) => {
    try {
      const scenario = testService.updateScenario(req.params.id, req.body);
      res.json({ success: true, data: scenario });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/scenarios/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const result = testService.deleteScenario(req.params.id);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/scenarios/:id/run',
  jwtAuth,
  validateParams(idParamSchema),
  async (req, res, next) => {
    try {
      const result = await testService.runScenario(req.params.id, req.user.userId);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

// Run all scenarios for an agent
router.post(
  '/run-all/:agentId',
  jwtAuth,
  validateParams(agentIdParamSchema),
  async (req, res, next) => {
    try {
      const results = await testService.runAllScenarios(req.params.agentId);
      res.json({ success: true, data: results });
    } catch (err) {
      next(err);
    }
  }
);

// Test results routes
router.get(
  '/results',
  jwtAuth,
  validateQuery(listResultsQuerySchema),
  (req, res, next) => {
    try {
      const result = testService.listTestResults(req.query);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/results/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const result = testService.getTestResultById(req.params.id);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
