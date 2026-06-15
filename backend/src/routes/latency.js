const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const latencyService = require('../services/latencyService');

router.get('/stats', jwtAuth, (req, res, next) => {
  try {
    const { agent_id, operation, hours } = req.query;
    res.json({ success: true, data: latencyService.getLatencyStats(agent_id, operation, hours ? parseInt(hours) : 24) });
  } catch (err) { next(err); }
});

router.get('/percentiles', jwtAuth, (req, res, next) => {
  try {
    const { agent_id, operation, hours } = req.query;
    if (!operation) return res.status(400).json({ error: 'operation is required' });
    res.json({ success: true, data: latencyService.getPercentiles(agent_id, operation, hours ? parseInt(hours) : 24) });
  } catch (err) { next(err); }
});

module.exports = router;
