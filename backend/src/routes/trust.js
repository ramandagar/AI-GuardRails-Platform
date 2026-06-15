const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateQuery, validateParams, paginationSchema } = require('../middleware/validation');
const trustService = require('../services/trustService');
const { z } = require('zod');

const agentIdParamSchema = z.object({
  agentId: z.string().uuid(),
});

const listTrustScoresQuerySchema = paginationSchema.extend({
  risk_level: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  deployment_readiness: z.enum(['ready', 'conditionally_ready', 'not_ready']).optional(),
});

router.get(
  '/',
  jwtAuth,
  validateQuery(listTrustScoresQuerySchema),
  (req, res, next) => {
    try {
      const result = trustService.listTrustScores(req.query);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:agentId',
  jwtAuth,
  validateParams(agentIdParamSchema),
  (req, res, next) => {
    try {
      const score = trustService.getTrustScore(req.params.agentId);
      res.json({ success: true, data: score });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:agentId/calculate',
  jwtAuth,
  validateParams(agentIdParamSchema),
  (req, res, next) => {
    try {
      const score = trustService.calculateTrustScore(req.params.agentId);
      res.json({ success: true, data: score });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:agentId/history',
  jwtAuth,
  validateParams(agentIdParamSchema),
  (req, res, next) => {
    try {
      const history = trustService.getTrustHistory(req.params.agentId);
      res.json({ success: true, data: history });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
