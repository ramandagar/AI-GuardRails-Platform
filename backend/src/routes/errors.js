const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateQuery, idParamSchema, validateParams } = require('../middleware/validation');
const errorService = require('../services/errorService');
const { z } = require('zod');

const listErrorsSchema = z.object({
  agent_id: z.string().uuid().optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  resolved: z.coerce.boolean().optional(),
  error_type: z.string().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

router.get('/', jwtAuth, validateQuery(listErrorsSchema), (req, res, next) => {
  try { res.json({ success: true, data: errorService.getErrors(req.query) }); } catch (err) { next(err); }
});

router.get('/stats', jwtAuth, (req, res, next) => {
  try { res.json({ success: true, data: errorService.getErrorStats(req.query.agent_id) }); } catch (err) { next(err); }
});

router.post('/:id/resolve', jwtAuth, validateParams(idParamSchema), (req, res, next) => {
  try { res.json({ success: true, data: errorService.resolveError(req.params.id, req.user.userId) }); } catch (err) { next(err); }
});

module.exports = router;
