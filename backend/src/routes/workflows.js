const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateParams, idParamSchema } = require('../middleware/validation');
const workflowService = require('../services/workflowService');
const { z } = require('zod');

const createWorkflowSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  steps: z.array(z.record(z.any())).min(1),
  trigger_type: z.enum(['manual', 'schedule', 'event', 'webhook']).default('manual'),
  trigger_config: z.record(z.any()).optional(),
});

const updateWorkflowSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  steps: z.array(z.record(z.any())).optional(),
  status: z.enum(['draft', 'active', 'paused', 'archived']).optional(),
});

router.get('/', jwtAuth, (req, res, next) => {
  try { res.json({ success: true, data: workflowService.listWorkflows(req.user.userId) }); } catch (err) { next(err); }
});

router.get('/:id', jwtAuth, validateParams(idParamSchema), (req, res, next) => {
  try { res.json({ success: true, data: workflowService.getWorkflow(req.params.id) }); } catch (err) { next(err); }
});

router.post('/', jwtAuth, validateBody(createWorkflowSchema), (req, res, next) => {
  try { res.status(201).json({ success: true, data: workflowService.createWorkflow(req.body, req.user.userId) }); } catch (err) { next(err); }
});

router.put('/:id', jwtAuth, validateParams(idParamSchema), validateBody(updateWorkflowSchema), (req, res, next) => {
  try { res.json({ success: true, data: workflowService.updateWorkflow(req.params.id, req.body) }); } catch (err) { next(err); }
});

router.delete('/:id', jwtAuth, validateParams(idParamSchema), (req, res, next) => {
  try { res.json({ success: true, data: workflowService.deleteWorkflow(req.params.id) }); } catch (err) { next(err); }
});

router.post('/:id/run', jwtAuth, validateParams(idParamSchema), (req, res, next) => {
  try { res.status(201).json({ success: true, data: workflowService.startRun(req.params.id, req.body) }); } catch (err) { next(err); }
});

router.get('/:id/runs', jwtAuth, validateParams(idParamSchema), (req, res, next) => {
  try { res.json({ success: true, data: workflowService.getRunHistory(req.params.id) }); } catch (err) { next(err); }
});

module.exports = router;
