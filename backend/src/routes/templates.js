const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams, idParamSchema } = require('../middleware/validation');
const templateService = require('../services/templateService');
const { z } = require('zod');

const createTemplateSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  category: z.string().max(100).optional(),
  config: z.record(z.any()),
});

const listTemplatesQuerySchema = z.object({
  category: z.string().optional(),
  is_official: z.coerce.boolean().optional(),
});

// List templates
router.get(
  '/',
  jwtAuth,
  validateQuery(listTemplatesQuerySchema),
  (req, res, next) => {
    try {
      const data = templateService.listTemplates(req.query);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Create template
router.post(
  '/',
  jwtAuth,
  validateBody(createTemplateSchema),
  (req, res, next) => {
    try {
      const data = templateService.createTemplate(req.body, req.user.userId);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Get template by ID
router.get(
  '/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const data = templateService.getTemplate(req.params.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Fork template (create agent from template)
router.post(
  '/:id/fork',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const data = templateService.forkTemplate(req.params.id, req.user.userId);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
