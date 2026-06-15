const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateParams, idParamSchema } = require('../middleware/validation');
const notificationService = require('../services/notificationService');
const emailService = require('../services/emailService');
const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const { z } = require('zod');

const listNotificationsQuerySchema = z.object({
  read: z.coerce.boolean().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

// List notifications for current user
router.get(
  '/',
  jwtAuth,
  (req, res, next) => {
    try {
      const userId = req.user.userId;
      const data = notificationService.getNotifications(userId, req.query);
      const unreadCount = notificationService.getUnreadCount(userId);
      res.json({ success: true, data, unreadCount });
    } catch (err) {
      next(err);
    }
  }
);

// Mark notification as read
router.post(
  '/:id/read',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const data = notificationService.markRead(req.params.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// Mark all notifications as read
router.post(
  '/read-all',
  jwtAuth,
  (req, res, next) => {
    try {
      const data = notificationService.markAllRead(req.user.userId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// ===== Email Notification Endpoints =====

// POST /api/notifications/test-email — send a test email
router.post(
  '/test-email',
  jwtAuth,
  async (req, res, next) => {
    try {
      const db = getDb();
      const user = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(req.user.userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      const result = await emailService.sendEmail(
        user.email,
        'Test Email — AI Guardrails Platform',
        `<h2>Test Email</h2><p>Hi ${user.name || 'there'},</p><p>If you received this, email notifications are working correctly.</p><p>— AI Guardrails Platform</p>`
      );
      res.json({ success: true, data: { sent: true, ...result } });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/notifications/preferences — get email preferences
router.get(
  '/preferences',
  jwtAuth,
  (req, res, next) => {
    try {
      const db = getDb();
      let prefs = db.prepare('SELECT * FROM email_preferences WHERE user_id = ?').get(req.user.userId);
      if (!prefs) {
        // Auto-create default preferences
        const id = generateId();
        const now = formatDate();
        db.prepare(
          'INSERT INTO email_preferences (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)'
        ).run(id, req.user.userId, now, now);
        prefs = db.prepare('SELECT * FROM email_preferences WHERE id = ?').get(id);
      }
      res.json({ success: true, data: prefs });
    } catch (err) {
      next(err);
    }
  }
);

const updatePreferencesSchema = z.object({
  guardrail_alerts: z.coerce.boolean().optional(),
  trust_score_changes: z.coerce.boolean().optional(),
  weekly_reports: z.coerce.boolean().optional(),
  marketing: z.coerce.boolean().optional(),
});

// PUT /api/notifications/preferences — update email preferences
router.put(
  '/preferences',
  jwtAuth,
  (req, res, next) => {
    try {
      const db = getDb();
      const validated = updatePreferencesSchema.parse(req.body);
      const now = formatDate();

      // Ensure row exists
      let prefs = db.prepare('SELECT * FROM email_preferences WHERE user_id = ?').get(req.user.userId);
      if (!prefs) {
        const id = generateId();
        db.prepare(
          'INSERT INTO email_preferences (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)'
        ).run(id, req.user.userId, now, now);
        prefs = db.prepare('SELECT * FROM email_preferences WHERE user_id = ?').get(req.user.userId);
      }

      const fields = [];
      const values = [];
      for (const [key, value] of Object.entries(validated)) {
        if (value !== undefined) {
          fields.push(`${key} = ?`);
          values.push(value ? 1 : 0);
        }
      }

      if (fields.length > 0) {
        fields.push('updated_at = ?');
        values.push(now);
        values.push(req.user.userId);
        db.prepare(`UPDATE email_preferences SET ${fields.join(', ')} WHERE user_id = ?`).run(...values);
      }

      const updated = db.prepare('SELECT * FROM email_preferences WHERE user_id = ?').get(req.user.userId);
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
