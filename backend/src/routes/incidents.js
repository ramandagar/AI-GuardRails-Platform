const express = require('express');
const router = express.Router();
const service = require('../services/incidentReplayService');

// POST /api/incidents/capture — capture snapshot
router.post('/capture', (req, res, next) => {
  try {
    const { session_id, step_number } = req.body;
    if (!session_id || step_number === undefined) {
      return res.status(400).json({ error: 'session_id and step_number are required' });
    }
    const result = service.captureSnapshot(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/incidents/replay — start replay
router.post('/replay', (req, res, next) => {
  try {
    const { session_id } = req.body;
    if (!session_id) return res.status(400).json({ error: 'session_id is required' });
    const result = service.startReplay(session_id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/incidents/:sessionId/timeline — get timeline
router.get('/:sessionId/timeline', (req, res, next) => {
  try {
    // Find snapshot by session ID
    const snapshots = service.listSnapshots({ session_id: req.params.sessionId });
    if (!snapshots || snapshots.length === 0) return res.status(404).json({ error: 'No snapshots found for this session' });
    const result = service.getIncidentTimeline(snapshots[0].id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/incidents/:sessionId/report — generate report
router.get('/:sessionId/report', (req, res, next) => {
  try {
    const result = service.generateIncidentReport(req.params.sessionId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/incidents/counterfactual — run counterfactual
router.post('/counterfactual', (req, res, next) => {
  try {
    const { replay_id, step_number, modified_input } = req.body;
    if (!replay_id || step_number === undefined || !modified_input) {
      return res.status(400).json({ error: 'replay_id, step_number, and modified_input are required' });
    }
    const result = service.runCounterfactual(replay_id, step_number, modified_input);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
