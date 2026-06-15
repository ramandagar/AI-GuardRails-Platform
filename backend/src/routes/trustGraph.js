const express = require('express');
const router = express.Router();
const service = require('../services/trustGraphService');

// POST /api/trust-graph/agents — register agent
router.post('/agents', (req, res, next) => {
  try {
    const { agent_id, name } = req.body;
    if (!agent_id || !name) return res.status(400).json({ error: 'agent_id and name are required' });
    const result = service.registerAgent(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/trust-graph/edges — create edge
router.post('/edges', (req, res, next) => {
  try {
    const { from_agent_id, to_agent_id } = req.body;
    if (!from_agent_id || !to_agent_id) return res.status(400).json({ error: 'from_agent_id and to_agent_id are required' });
    // Map to service field names
    const edgeData = { ...req.body, source_agent_id: from_agent_id, target_agent_id: to_agent_id };
    const result = service.createEdge(edgeData);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/trust-graph/intercept — intercept A2A call
router.post('/intercept', (req, res, next) => {
  try {
    const source_agent_id = req.body.source_agent_id || req.body.from_agent_id;
    const target_agent_id = req.body.target_agent_id || req.body.to_agent_id;
    if (!source_agent_id || !target_agent_id) return res.status(400).json({ error: 'source_agent_id and target_agent_id (or from_agent_id and to_agent_id) are required' });
    const interceptData = { ...req.body, source_agent_id, target_agent_id };
    const result = service.interceptAgentCall(interceptData);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/trust-graph — get full graph
router.get('/', (req, res, next) => {
  try {
    const graph = service.getGraphVisualization();
    res.json({ success: true, data: graph });
  } catch (err) { next(err); }
});

// GET /api/trust-graph/stats — graph statistics
router.get('/stats', (req, res, next) => {
  try {
    const stats = { agents: service.listNodes().length, edges: service.listEdges().length };
    res.json({ success: true, data: stats });
  } catch (err) { next(err); }
});

// GET /api/trust-graph/violations — get violations
router.get('/violations', (req, res, next) => {
  try {
    const violations = service.listEdges().filter(e => e.anomaly_score > 0.5);
    res.json({ success: true, data: violations, total: violations.length });
  } catch (err) { next(err); }
});

// GET /api/trust-graph/agents/:id — get agent connections
router.get('/agents/:id', (req, res, next) => {
  try {
    const result = service.getAgentConnections(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
