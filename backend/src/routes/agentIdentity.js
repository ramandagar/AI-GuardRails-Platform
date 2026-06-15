const express = require('express');
const router = express.Router();
const service = require('../services/agentIAMService');

// POST /api/agent-identity — create identity
router.post('/', (req, res, next) => {
  try {
    const { agent_id, purpose, scope } = req.body;
    if (!agent_id) return res.status(400).json({ error: 'agent_id is required' });
    const result = service.createIdentity(agent_id, purpose, scope);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/agent-identity — list all identities
router.get('/', (req, res, next) => {
  try {
    const identities = service.listIdentities();
    res.json({ success: true, data: identities, total: identities.length });
  } catch (err) { next(err); }
});

// GET /api/agent-identity/:agentId — get identity
router.get('/:agentId', (req, res, next) => {
  try {
    const identity = service.getIdentity(req.params.agentId);
    res.json({ success: true, data: identity });
  } catch (err) { next(err); }
});

// POST /api/agent-identity/:agentId/rotate — rotate credentials
router.post('/:agentId/rotate', (req, res, next) => {
  try {
    const result = service.rotateCredentials(req.params.agentId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/agent-identity/:agentId/revoke — revoke identity
router.post('/:agentId/revoke', (req, res, next) => {
  try {
    const result = service.revokeIdentity(req.params.agentId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
