const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateParams, idParamSchema } = require('../middleware/validation');
const sharingService = require('../services/sharingService');
const { z } = require('zod');

const shareSchema = z.object({
  agent_id: z.string().uuid(),
  user_id: z.string().uuid(),
  permission: z.enum(['view', 'edit', 'admin']).default('view'),
});

router.get('/my-shares', jwtAuth, (req, res, next) => {
  try { res.json({ success: true, data: sharingService.getSharedAgents(req.user.userId) }); } catch (err) { next(err); }
});

router.get('/agent/:agentId', jwtAuth, validateParams(z.object({ agentId: z.string().uuid() })), (req, res, next) => {
  try { res.json({ success: true, data: sharingService.getAgentShares(req.params.agentId) }); } catch (err) { next(err); }
});

router.post('/', jwtAuth, validateBody(shareSchema), (req, res, next) => {
  try { res.status(201).json({ success: true, data: sharingService.shareAgent(req.body.agent_id, req.body.user_id, req.body.permission, req.user.userId) }); } catch (err) { next(err); }
});

router.delete('/', jwtAuth, validateBody(z.object({ agent_id: z.string().uuid(), user_id: z.string().uuid() })), (req, res, next) => {
  try { res.json({ success: true, data: sharingService.removeShare(req.body.agent_id, req.body.user_id) }); } catch (err) { next(err); }
});

module.exports = router;
