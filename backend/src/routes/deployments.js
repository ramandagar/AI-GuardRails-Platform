const express = require('express');
const router = express.Router();
const featureFlagRouter = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateParams, idParamSchema } = require('../middleware/validation');
const deploymentService = require('../services/deploymentService');
const { z } = require('zod');

// --- Deployment / Environment routes ---

const createEnvironmentSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.string().default('development'),
  config: z.record(z.any()).optional(),
});

const promoteSchema = z.object({
  agent_id: z.string().min(1),
  from_env: z.string().min(1),
  to_env: z.string().min(1),
});

const agentIdParamSchema = z.object({
  agentId: z.string().min(1, 'Agent ID is required'),
});

// List environments
router.get(
  '/environments',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = deploymentService.listEnvironments();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Create environment
router.post(
  '/environments',
  jwtAuth,
  validateBody(createEnvironmentSchema),
  (req, res, next) => {
    try {
      const data = deploymentService.createEnvironment(req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Promote deployment
router.post(
  '/promote',
  jwtAuth,
  validateBody(promoteSchema),
  (req, res, next) => {
    try {
      const data = deploymentService.promoteDeployment(
        req.body.agent_id,
        req.body.from_env,
        req.body.to_env,
        req.user.userId
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Get deployment history
router.get(
  '/history/:agentId',
  jwtAuth,
  validateParams(agentIdParamSchema),
  (req, res, next) => {
    try {
      const data = deploymentService.getDeploymentHistory(req.params.agentId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// --- Feature flag routes ---

const createFeatureFlagSchema = z.object({
  key: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  enabled: z.boolean().optional(),
  target_roles: z.array(z.string()).optional(),
  target_users: z.array(z.string()).optional(),
});

// List feature flags
featureFlagRouter.get(
  '/',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = deploymentService.listFeatureFlags();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Create feature flag
featureFlagRouter.post(
  '/',
  jwtAuth,
  validateBody(createFeatureFlagSchema),
  (req, res, next) => {
    try {
      const data = deploymentService.createFeatureFlag(req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Toggle feature flag
featureFlagRouter.patch(
  '/:id/toggle',
  jwtAuth,
  validateParams(idParamSchema),
  validateBody(z.object({ enabled: z.boolean() })),
  (req, res, next) => {
    try {
      const data = deploymentService.toggleFeatureFlag(req.params.id, req.body.enabled);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
module.exports.featureFlagRouter = featureFlagRouter;
