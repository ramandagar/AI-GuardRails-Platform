const express = require('express');
const router = express.Router();
const service = require('../services/modelConsistencyService');

// POST /api/model-consistency/tests — create test
router.post('/tests', (req, res, next) => {
  try {
    const { test_name, test_input, models } = req.body;
    if (!test_name || !test_input) {
      return res.status(400).json({ error: 'test_name and test_input are required' });
    }
    const result = service.createTest(test_name, test_input, models || []);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/model-consistency/tests/:id/run — run test
router.post('/tests/:id/run', (req, res, next) => {
  try {
    const result = service.runConsistencyTest(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/model-consistency/tests — list tests
router.get('/tests', (req, res, next) => {
  try {
    const result = service.listTests(parseInt(req.query.limit) || 50);
    res.json({ success: true, data: result, total: result.length });
  } catch (err) { next(err); }
});

// GET /api/model-consistency/tests/:id — get results
router.get('/tests/:id', (req, res, next) => {
  try {
    const result = service.getTestResults(req.params.id);
    if (!result) return res.status(404).json({ error: 'Test not found' });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/model-consistency/matrix — compatibility matrix
router.get('/matrix', (req, res, next) => {
  try {
    const result = service.getCompatibilityMatrix();
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/model-consistency/compare — compare two outputs
router.post('/compare', (req, res, next) => {
  try {
    const { output_a, output_b } = req.body;
    if (!output_a || !output_b) {
      return res.status(400).json({ error: 'output_a and output_b are required' });
    }
    const result = service.compareOutputs(output_a, output_b);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
