const express = require('express');
const router = express.Router();
const service = require('../services/modelGateService');

// POST /api/model-gate/detect — detect model update
router.post('/detect', (req, res, next) => {
  try {
    const { provider, model_name } = req.body;
    if (!provider || !model_name) return res.status(400).json({ error: 'provider and model_name are required' });
    const result = service.detectModelUpdate(req.body);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/model-gate/test — run regression tests
router.post('/test', (req, res, next) => {
  try {
    const { agent_id, model_version_id } = req.body;
    if (!agent_id || !model_version_id) return res.status(400).json({ error: 'agent_id and model_version_id are required' });
    const result = service.runRegressionTests(agent_id, model_version_id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/model-gate/decision/:agentId — get deployment decision
router.get('/decision/:agentId', (req, res, next) => {
  try {
    const { model_version_id } = req.query;
    if (!model_version_id) return res.status(400).json({ error: 'model_version_id query param required' });
    const result = service.getDeploymentDecision(req.params.agentId, model_version_id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/model-gate/history — model version history
router.get('/history', (req, res, next) => {
  try {
    const history = service.getModelVersions(req.query.provider, req.query.model_name);
    res.json({ success: true, data: history, total: history.length });
  } catch (err) { next(err); }
});

// GET /api/model-gate/results/:versionId — regression test results
router.get('/results/:versionId', (req, res, next) => {
  try {
    const results = service.getDeploymentDecision(req.params.versionId);
    res.json({ success: true, data: results, total: results.length });
  } catch (err) { next(err); }
});

module.exports = router;
