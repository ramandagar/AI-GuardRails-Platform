const express = require('express');
const router = express.Router();
const service = require('../services/cascadeFirewallService');

// POST /api/cascade/rules — create rule
router.post('/rules', (req, res, next) => {
  try {
    const { name, source_agent_id, target_agent_id, max_failure_rate, max_latency_ms } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }
    const result = service.createCascadeRule({ name, source_agent_id, target_agent_id, max_failure_rate, max_latency_ms });
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/cascade/rules — list rules
router.get('/rules', (req, res, next) => {
  try {
    const result = service.getCascadeRules();
    res.json({ success: true, data: result, total: result.length });
  } catch (err) { next(err); }
});

// POST /api/cascade/check — check cascade risk
router.post('/check', (req, res, next) => {
  try {
    const { source_agent_id, target_agent_id } = req.body;
    if (!source_agent_id || !target_agent_id) {
      return res.status(400).json({ error: 'source_agent_id and target_agent_id are required' });
    }
    const result = service.checkCascadeRisk(source_agent_id, target_agent_id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/cascade/intercept — record interaction
router.post('/intercept', (req, res, next) => {
  try {
    const { source_agent_id, target_agent_id, success, latency_ms } = req.body;
    if (!source_agent_id || !target_agent_id || success === undefined) {
      return res.status(400).json({ error: 'source_agent_id, target_agent_id, and success are required' });
    }
    const result = service.recordInteraction(source_agent_id, target_agent_id, success, latency_ms || 0);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/cascade/events — list events
router.get('/events', (req, res, next) => {
  try {
    const result = service.getCascadeEvents(req.query);
    res.json({ success: true, data: result, total: result.length });
  } catch (err) { next(err); }
});

// POST /api/cascade/rules/:id/trip — trip breaker
router.post('/rules/:id/trip', (req, res, next) => {
  try {
    const result = service.tripCircuitBreaker(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/cascade/rules/:id/reset — reset breaker
router.post('/rules/:id/reset', (req, res, next) => {
  try {
    const result = service.resetCircuitBreaker(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// DELETE /api/cascade/rules/:id — delete rule
router.delete('/rules/:id', (req, res, next) => {
  try {
    const result = service.deleteRule(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
