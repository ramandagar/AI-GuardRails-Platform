const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateParams, idParamSchema } = require('../middleware/validation');
const slaService = require('../services/slaService');
const { z } = require('zod');

const slaConfigSchema = z.object({
  availability_target: z.number().min(0).max(100).optional(),
  response_time_p95_ms: z.number().int().positive().optional(),
  error_rate_max: z.number().min(0).max(100).optional(),
});

router.get('/:agentId', jwtAuth, validateParams(z.object({ agentId: z.string().uuid() })), (req, res, next) => {
  try {
    const config = slaService.getSlaConfig(req.params.agentId);
    const compliance = slaService.checkSlaCompliance(req.params.agentId);
    res.json({ success: true, data: { config, compliance } });
  } catch (err) { next(err); }
});

router.put('/:agentId', jwtAuth, validateParams(z.object({ agentId: z.string().uuid() })), validateBody(slaConfigSchema), (req, res, next) => {
  try { res.json({ success: true, data: slaService.setSlaConfig(req.params.agentId, req.body) }); } catch (err) { next(err); }
});

module.exports = router;
