const express = require('express');
const router = express.Router();
const { jwtAuth, requireRole } = require('../middleware/auth');
const { validateBody, idParamSchema, validateParams } = require('../middleware/validation');
const backupService = require('../services/backupService');
const { z } = require('zod');

const createBackupSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.enum(['full', 'data', 'schema']).default('full'),
});

router.get('/', jwtAuth, (req, res, next) => {
  try { res.json({ success: true, data: backupService.listBackups() }); } catch (err) { next(err); }
});

router.post('/', jwtAuth, requireRole(['admin']), validateBody(createBackupSchema), (req, res, next) => {
  try { res.status(201).json({ data: backupService.createBackup(req.body.name, req.user.userId, req.body.type) }); } catch (err) { next(err); }
});

router.post('/:id/restore', jwtAuth, requireRole(['admin']), validateParams(idParamSchema), (req, res, next) => {
  try { res.json({ success: true, data: backupService.restoreBackup(req.params.id) }); } catch (err) { next(err); }
});

router.delete('/:id', jwtAuth, requireRole(['admin']), validateParams(idParamSchema), (req, res, next) => {
  try { res.json({ success: true, data: backupService.deleteBackup(req.params.id) }); } catch (err) { next(err); }
});

module.exports = router;
