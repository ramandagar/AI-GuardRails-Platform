const express = require('express');
const router = express.Router();
const service = require('../services/purposeBindingService');

// POST /api/purpose-binding — set binding
router.post('/', (req, res, next) => {
  try {
    const { agent_id, purpose_statement, allowed_tools, allowed_domains } = req.body;
    if (!agent_id || !purpose_statement) {
      return res.status(400).json({ error: 'agent_id and purpose_statement are required' });
    }
    const result = service.setPurposeBinding(agent_id, purpose_statement, allowed_tools, allowed_domains);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/purpose-binding — list all bindings
router.get('/', (req, res, next) => {
  try {
    const result = service.listBindings();
    res.json({ success: true, data: result, total: result.length });
  } catch (err) { next(err); }
});

// GET /api/purpose-binding/:agentId — get binding
router.get('/:agentId', (req, res, next) => {
  try {
    const binding = service.getPurposeBinding(req.params.agentId);
    if (!binding) return res.status(404).json({ error: 'No purpose binding found for this agent' });
    res.json({ success: true, data: binding });
  } catch (err) { next(err); }
});

// POST /api/purpose-binding/check — check compliance
router.post('/check', (req, res, next) => {
  try {
    const { agent_id, action_type, action_target, context } = req.body;
    if (!agent_id || !action_type) {
      return res.status(400).json({ error: 'agent_id and action_type are required' });
    }
    const result = service.checkPurposeCompliance(agent_id, action_type, action_target, context);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/purpose-binding/:agentId/violations — list violations
router.get('/:agentId/violations', (req, res, next) => {
  try {
    const result = service.listViolations(req.params.agentId, parseInt(req.query.limit) || 50);
    res.json({ success: true, data: result, total: result.length });
  } catch (err) { next(err); }
});

// PUT /api/purpose-binding/:agentId — update binding
router.put('/:agentId', (req, res, next) => {
  try {
    const existing = service.getPurposeBinding(req.params.agentId);
    if (!existing) return res.status(404).json({ error: 'No purpose binding found for this agent' });

    const result = service.setPurposeBinding(
      req.params.agentId,
      req.body.purpose_statement || existing.purpose_statement,
      req.body.allowed_tools || existing.allowed_tools,
      req.body.allowed_domains || existing.allowed_domains
    );
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// DELETE /api/purpose-binding/:agentId — delete binding
router.delete('/:agentId', (req, res, next) => {
  try {
    const result = service.deleteBinding(req.params.agentId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
