const express = require('express');
const router = express.Router();
const { jwtAuth, requireRole } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams, paginationSchema, idParamSchema } = require('../middleware/validation');
const agentService = require('../services/agentService');
const { z } = require('zod');
const logger = require('../utils/logger');

const createAgentBodySchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  system_prompt: z.string().max(10000).optional(),
  model_config: z.record(z.any()).optional(),
  tools: z.array(z.string()).optional(),
  status: z.enum(['draft', 'active', 'paused', 'archived']).default('draft'),
});

const updateAgentBodySchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  system_prompt: z.string().max(10000).optional(),
  model_config: z.record(z.any()).optional(),
  tools: z.array(z.string()).optional(),
  status: z.enum(['draft', 'active', 'paused', 'archived']).optional(),
});

const listAgentsQuerySchema = paginationSchema.extend({
  status: z.enum(['draft', 'active', 'paused', 'archived']).optional(),
  owner_id: z.string().uuid().optional(),
});

router.post(
  '/',
  jwtAuth,
  requireRole('admin', 'operator'),
  validateBody(createAgentBodySchema),
  (req, res, next) => {
    try {
      const data = {
        ...req.body,
        owner_id: req.body.owner_id || req.user.userId,
      };
      const agent = agentService.createAgent(data);
      res.status(201).json({ success: true, data: agent });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/',
  jwtAuth,
  validateQuery(listAgentsQuerySchema),
  (req, res, next) => {
    try {
      const result = agentService.listAgents(req.query);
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
      const agent = agentService.getAgentById(req.params.id);
      res.json({ success: true, data: agent });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/:id',
  jwtAuth,
  validateParams(idParamSchema),
  validateBody(updateAgentBodySchema),
  (req, res, next) => {
    try {
      const existingAgent = agentService.getAgentById(req.params.id);
      if (existingAgent.owner_id !== req.user.userId && req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: { message: 'Only the owner or admin can update this agent', statusCode: 403 },
        });
      }
      const agent = agentService.updateAgent(req.params.id, req.body);
      res.json({ success: true, data: agent });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  jwtAuth,
  requireRole('admin', 'operator'),
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const existingAgent = agentService.getAgentById(req.params.id);
      if (existingAgent.owner_id !== req.user.userId && req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: { message: 'Only the owner or admin can delete this agent', statusCode: 403 },
        });
      }
      const result = agentService.deleteAgent(req.params.id);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
