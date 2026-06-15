const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateParams, idParamSchema } = require('../middleware/validation');
const securityService = require('../services/securityService');
const { z } = require('zod');

// Security dashboard
router.get(
  '/dashboard',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = securityService.getSecurityDashboard();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Scan for PII
router.get(
  '/scan-pii',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = securityService.scanForPII();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// --- API Keys ---

const createApiKeySchema = z.object({
  name: z.string().min(1).max(255),
  rateLimit: z.number().int().positive().optional(),
});

// List API keys
router.get(
  '/api-keys',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = securityService.listApiKeys(req.user.userId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Create API key
router.post(
  '/api-keys',
  jwtAuth,
  validateBody(createApiKeySchema),
  (req, res, next) => {
    try {
      const data = securityService.createApiKey(req.user.userId, req.body.name, req.body.rateLimit);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Revoke API key
router.delete(
  '/api-keys/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const data = securityService.revokeApiKey(req.params.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// --- Sessions ---

// List sessions
router.get(
  '/sessions',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = securityService.listSessions(req.user.userId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Revoke session
router.delete(
  '/sessions/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const data = securityService.revokeSession(req.params.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
