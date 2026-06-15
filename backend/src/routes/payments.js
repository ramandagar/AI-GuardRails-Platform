const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams, paginationSchema, idParamSchema } = require('../middleware/validation');
const paymentService = require('../services/paymentService');
const { z } = require('zod');

const createPaymentBodySchema = z.object({
  amount: z.number().positive(),
  currency: z.string().length(3).default('USD'),
  payment_method: z.enum(['mock_card', 'mock_bank', 'mock_wallet']),
  description: z.string().max(1000).optional(),
  metadata: z.record(z.any()).optional(),
});

const refundBodySchema = z.object({
  reason: z.string().max(500).optional(),
});

const listPaymentsQuerySchema = paginationSchema.extend({
  status: z.enum(['pending', 'completed', 'failed', 'refunded']).optional(),
  payment_method: z.enum(['mock_card', 'mock_bank', 'mock_wallet']).optional(),
});

router.post(
  '/',
  jwtAuth,
  validateBody(createPaymentBodySchema),
  (req, res, next) => {
    try {
      const payment = paymentService.createPayment(req.user.userId, req.body);
      res.status(201).json({ success: true, data: payment });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/process',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const payment = paymentService.processPayment(req.params.id);
      res.json({ success: true, data: payment });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/refund',
  jwtAuth,
  validateParams(idParamSchema),
  validateBody(refundBodySchema),
  (req, res, next) => {
    try {
      const payment = paymentService.refundPayment(req.params.id, req.body.reason);
      res.json({ success: true, data: payment });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/',
  jwtAuth,
  validateQuery(listPaymentsQuerySchema),
  (req, res, next) => {
    try {
      const filters = { ...req.query, user_id: req.user.role !== 'admin' ? req.user.userId : undefined };
      const result = paymentService.listPayments(filters);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/stats/overview',
  jwtAuth,
  (req, res, next) => {
    try {
      const userId = req.user.role !== 'admin' ? req.user.userId : null;
      const stats = paymentService.getPaymentStats(userId);
      res.json({ success: true, data: stats });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id',
  jwtAuth,
  validateParams(idParamSchema),
  (req, res, next) => {
    try {
      const payment = paymentService.getPaymentById(req.params.id);
      if (payment.user_id !== req.user.userId && req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: { message: 'Access denied', statusCode: 403 },
        });
      }
      res.json({ success: true, data: payment });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
