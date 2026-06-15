const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateParams, idParamSchema } = require('../middleware/validation');
const webhookService = require('../services/webhookService');
const { z } = require('zod');

const createWebhookSchema = z.object({
  url: z.string().url(),
  events: z.array(z.string()).min(1),
  secret: z.string().optional(),
});

// List webhooks
router.get(
  '/',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = webhookService.listWebhooks();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Create webhook
router.post(
  '/',
  jwtAuth,
  validateBody(createWebhookSchema),
  (req, res, next) => {
    try {
      const data = webhookService.createWebhook(req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Delete webhook
router.delete(
  '/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const data = webhookService.deleteWebhook(req.params.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Get webhook deliveries
router.get(
  '/:id/deliveries',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const data = webhookService.getDeliveries(req.params.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
