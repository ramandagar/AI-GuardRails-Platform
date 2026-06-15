const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateQuery } = require('../middleware/validation');
const { z } = require('zod');
const memoryPoisonService = require('../services/memoryPoisonService');

router.use(jwtAuth);

// POST /api/memory-poison/scan - Scan content for poison
const scanSchema = z.object({
  content: z.string().min(1, 'content is required'),
  options: z.record(z.any()).optional(),
});

router.post('/scan', validateBody(scanSchema), (req, res, next) => {
  try {
    const result = memoryPoisonService.scanForPoison(req.body.content, req.body.options);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/memory-poison/write - Write memory with poison check
router.post('/write', (req, res, next) => {
  try {
    const result = memoryPoisonService.writeMemory(req.body);
    const status = result.quarantined ? 422 : 201;
    res.status(status).json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/memory-poison/quarantine - List quarantined memories
router.get('/quarantine', (req, res, next) => {
  try {
    const result = memoryPoisonService.getQuarantinedMemories(req.query.agent_id, req.query);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// POST /api/memory-poison/quarantine/:id/review - Review quarantine entry
const reviewSchema = z.object({
  disposition: z.enum(['confirmed_poison', 'false_positive', 'released']),
});

router.post('/quarantine/:id/review', validateBody(reviewSchema), (req, res, next) => {
  try {
    const result = memoryPoisonService.reviewQuarantine(req.params.id, req.body.disposition, req.user.userId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/memory-poison/stats/:agentId - Get memory scan stats
router.get('/stats/:agentId', (req, res, next) => {
  try {
    const result = memoryPoisonService.getMemoryStats(req.params.agentId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
