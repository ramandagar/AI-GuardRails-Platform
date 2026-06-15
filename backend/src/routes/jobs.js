const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, idParamSchema, validateParams } = require('../middleware/validation');
const jobQueueService = require('../services/jobQueueService');
const { z } = require('zod');

const enqueueSchema = z.object({
  type: z.string().min(1),
  payload: z.any().optional(),
  priority: z.number().int().default(0),
  maxAttempts: z.number().int().positive().default(3),
  scheduledFor: z.string().optional(),
});

router.get('/', jwtAuth, (req, res, next) => {
  try { res.json({ success: true, data: jobQueueService.listJobs(req.query) }); } catch (err) { next(err); }
});

router.get('/stats', jwtAuth, (req, res, next) => {
  try { res.json({ success: true, data: jobQueueService.getJobStats() }); } catch (err) { next(err); }
});

router.post('/', jwtAuth, validateBody(enqueueSchema), (req, res, next) => {
  try { res.status(201).json({ success: true, data: jobQueueService.enqueueJob(req.body.type, req.body.payload, req.body) }); } catch (err) { next(err); }
});

router.post('/:id/cancel', jwtAuth, validateParams(idParamSchema), (req, res, next) => {
  try { res.json({ success: true, data: jobQueueService.cancelJob(req.params.id) }); } catch (err) { next(err); }
});

module.exports = router;
