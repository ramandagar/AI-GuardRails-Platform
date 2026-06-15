const express = require('express');
const router = express.Router();
const service = require('../services/actionTerminationService');

// POST /api/actions/intercept — intercept an action
router.post('/intercept', (req, res, next) => {
  try {
    const { agent_id, action_type, action_target, payload } = req.body;
    if (!agent_id || !action_type || !action_target) {
      return res.status(400).json({ error: 'agent_id, action_type, and action_target are required' });
    }
    const result = service.interceptAction(agent_id, action_type, action_target, payload);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/actions/circuit-breakers — create circuit breaker
router.post('/circuit-breakers', (req, res, next) => {
  try {
    const { agent_id, action_type, threshold } = req.body;
    if (!agent_id || !action_type) {
      return res.status(400).json({ error: 'agent_id and action_type are required' });
    }
    const result = service.createCircuitBreaker(agent_id, action_type, threshold);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/actions/circuit-breakers — list circuit breakers
router.get('/circuit-breakers', (req, res, next) => {
  try {
    const breakers = service.getCircuitBreakerStatus(req.query.agent_id);
    res.json({ success: true, data: breakers, total: breakers.length });
  } catch (err) { next(err); }
});

// POST /api/actions/circuit-breakers/:id/trip — trip breaker
router.post('/circuit-breakers/:id/trip', (req, res, next) => {
  try {
    const result = service.tripCircuitBreaker(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/actions/circuit-breakers/:id/reset — reset breaker
router.post('/circuit-breakers/:id/reset', (req, res, next) => {
  try {
    const result = service.resetCircuitBreaker(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/actions/intercepts — list intercepts
router.get('/intercepts', (req, res, next) => {
  try {
    const intercepts = service.getInterceptHistory(req.query.agent_id, req.query);
    res.json({ success: true, data: intercepts, total: intercepts.length });
  } catch (err) { next(err); }
});

module.exports = router;
