const express = require('express');
const router = express.Router();
const service = require('../services/indirectInjectionService');

// POST /api/indirect-injection/scan — scan content
router.post('/scan', (req, res, next) => {
  try {
    const { content, source_type, source_url } = req.body;
    if (!content) {
      return res.status(400).json({ error: 'content is required' });
    }
    const result = service.scanExternalContent(content, source_type || 'unknown', source_url);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/indirect-injection/history — scan history
router.get('/history', (req, res, next) => {
  try {
    const result = service.getScanHistory(req.query);
    res.json({ success: true, data: result, total: result.length });
  } catch (err) { next(err); }
});

// POST /api/indirect-injection/quarantine/:id — quarantine content
router.post('/quarantine/:id', (req, res, next) => {
  try {
    const result = service.quarantineContent(req.params.id);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/indirect-injection/stats — scan statistics
router.get('/stats', (req, res, next) => {
  try {
    const result = service.getScanStats();
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/indirect-injection/classify — classify content trust
router.post('/classify', (req, res, next) => {
  try {
    const { content, source } = req.body;
    if (!content) {
      return res.status(400).json({ error: 'content is required' });
    }
    const result = service.classifyContentTrust(content, source || {});
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
