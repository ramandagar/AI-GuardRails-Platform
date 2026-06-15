const express = require('express');
const router = express.Router();
const service = require('../services/escalationService');

// POST /api/escalation/policies — create policy
router.post('/policies', (req, res, next) => {
  try {
    const result = service.createPolicy(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/escalation/policies — list policies
router.get('/policies', (req, res, next) => {
  try {
    const result = service.listPolicies();
    res.json({ success: true, data: result, total: result.length });
  } catch (err) { next(err); }
});

// PUT /api/escalation/policies/:id — update policy
router.put('/policies/:id', (req, res, next) => {
  try {
    const result = service.updatePolicy(req.params.id, req.body);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// DELETE /api/escalation/policies/:id — delete policy
router.delete('/policies/:id', (req, res, next) => {
  try {
    const result = service.deletePolicy(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/escalation/check — check if escalation needed
router.post('/check', (req, res, next) => {
  try {
    const { agent_id, session_id, context } = req.body;
    if (!agent_id) {
      return res.status(400).json({ error: 'agent_id is required' });
    }
    const result = service.checkEscalationNeeded(agent_id, session_id, context || {});
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/escalation/requests — create escalation
router.post('/requests', (req, res, next) => {
  try {
    const { agent_id, reason, context, channel } = req.body;
    if (!agent_id || !reason) {
      return res.status(400).json({ error: 'agent_id and reason are required' });
    }
    const result = service.createEscalation(agent_id, reason, context || {}, channel || 'dashboard');
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// PUT /api/escalation/requests/:id/acknowledge — acknowledge
router.put('/requests/:id/acknowledge', (req, res, next) => {
  try {
    const result = service.acknowledgeEscalation(req.params.id, req.user?.userId || req.body.user_id || 'system');
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// PUT /api/escalation/requests/:id/resolve — resolve
router.put('/requests/:id/resolve', (req, res, next) => {
  try {
    const { resolution } = req.body;
    if (!resolution) return res.status(400).json({ error: 'resolution is required' });
    const result = service.resolveEscalation(req.params.id, req.user?.userId || req.body.user_id || 'system', resolution);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// PUT /api/escalation/requests/:id/dismiss — dismiss
router.put('/requests/:id/dismiss', (req, res, next) => {
  try {
    const result = service.dismissEscalation(req.params.id, req.user?.userId || req.body.user_id || 'system');
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/escalation/requests — list escalations
router.get('/requests', (req, res, next) => {
  try {
    const result = service.listEscalations(req.query);
    res.json({ success: true, data: result, total: result.length });
  } catch (err) { next(err); }
});

// GET /api/escalation/stats — escalation statistics
router.get('/stats', (req, res, next) => {
  try {
    const result = service.getEscalationStats();
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
