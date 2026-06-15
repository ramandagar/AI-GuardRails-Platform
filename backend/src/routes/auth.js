const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody } = require('../middleware/validation');
const userService = require('../services/userService');
const { createSession: createSecuritySession } = require('../services/securityService');
const logger = require('../utils/logger');
const { z } = require('zod');

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(255),
  role: z.enum(['admin', 'operator', 'viewer']).default('viewer'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const updateProfileSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  email: z.string().email().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

router.post(
  '/register',
  validateBody(registerSchema),
  async (req, res, next) => {
    try {
      // Prevent self-assignment of admin role
      const body = { ...req.body, role: req.body.role === 'admin' ? 'viewer' : req.body.role };
      const user = await userService.createUser(body);
      const authResult = await userService.authenticateUser(req.body.email, req.body.password);
      res.status(201).json({
        success: true,
        data: {
          user: authResult.user,
          token: authResult.token,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/login',
  validateBody(loginSchema),
  async (req, res, next) => {
    try {
      const result = await userService.authenticateUser(req.body.email, req.body.password);
      try {
        const ip = req.ip || req.connection?.remoteAddress || 'unknown';
        const userAgent = req.headers['user-agent'] || 'unknown';
        createSecuritySession(result.user.id, result.token, ip, userAgent);
      } catch (e) { logger.warn(`Failed to create security session: ${e.message}`); }
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/me',
  jwtAuth,
  (req, res, next) => {
    try {
      const user = userService.getUserById(req.user.userId);
      res.json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/me',
  jwtAuth,
  validateBody(updateProfileSchema),
  async (req, res, next) => {
    try {
      const user = await userService.updateUser(req.user.userId, req.body);
      res.json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/change-password',
  jwtAuth,
  validateBody(changePasswordSchema),
  async (req, res, next) => {
    try {
      const result = await userService.changePassword(
        req.user.userId,
        req.body.currentPassword,
        req.body.newPassword
      );
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
