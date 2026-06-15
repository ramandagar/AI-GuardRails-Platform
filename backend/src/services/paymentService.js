const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError } = require('../utils/errors');

const createPaymentSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().length(3).default('USD'),
  payment_method: z.enum(['mock_card', 'mock_bank', 'mock_wallet']),
  description: z.string().max(1000).optional(),
  metadata: z.record(z.any()).optional(),
});

function createPayment(userId, data) {
  const validated = createPaymentSchema.parse(data);
  const db = getDb();
  const id = generateId();
  const now = formatDate();

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  const stmt = db.prepare(`
    INSERT INTO payments (id, user_id, amount, currency, status, payment_method, description, metadata, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id, userId, validated.amount, validated.currency,
    validated.payment_method,
    validated.description || null,
    validated.metadata ? JSON.stringify(validated.metadata) : null,
    now, now
  );

  logger.info(`Payment created: ${id} for user ${userId}, amount: ${validated.amount} ${validated.currency}`);
  return getPaymentById(id);
}

function processPayment(paymentId) {
  const db = getDb();
  const now = formatDate();

  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
  if (!payment) {
    throw new NotFoundError('Payment not found');
  }

  if (payment.status !== 'pending') {
    throw new ValidationError(`Payment cannot be processed: current status is ${payment.status}`);
  }

  const rand = Math.random();
  let newStatus;
  let failureReason = null;

  if (rand < 0.85) {
    newStatus = 'completed';
  } else if (rand < 0.95) {
    newStatus = 'failed';
    failureReason = 'Transaction declined by payment provider';
  } else {
    newStatus = 'failed';
    failureReason = 'Payment gateway timeout';
  }

  db.prepare(`
    UPDATE payments SET status = ?, failure_reason = ?, updated_at = ? WHERE id = ?
  `).run(newStatus, failureReason, now, paymentId);

  logger.info(`Payment ${paymentId} processed: ${newStatus}${failureReason ? ` (${failureReason})` : ''}`);
  return getPaymentById(paymentId);
}

function refundPayment(paymentId, reason) {
  const db = getDb();
  const now = formatDate();

  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
  if (!payment) {
    throw new NotFoundError('Payment not found');
  }

  if (payment.status !== 'completed') {
    throw new ValidationError(`Only completed payments can be refunded. Current status: ${payment.status}`);
  }

  db.prepare(`
    UPDATE payments SET status = 'refunded', failure_reason = ?, updated_at = ? WHERE id = ?
  `).run(reason || 'Refund requested by user', now, paymentId);

  logger.info(`Payment ${paymentId} refunded: ${reason || 'No reason provided'}`);
  return getPaymentById(paymentId);
}

function listPayments(filters = {}) {
  const db = getDb();
  const { user_id, status, payment_method, page = 1, perPage = 20 } = filters;

  let query = 'SELECT * FROM payments WHERE 1=1';
  const params = [];

  if (user_id) {
    query += ' AND user_id = ?';
    params.push(user_id);
  }

  if (status) {
    query += ' AND status = ?';
    params.push(status);
  }

  if (payment_method) {
    query += ' AND payment_method = ?';
    params.push(payment_method);
  }

  query += ' ORDER BY created_at DESC';

  const payments = db.prepare(query).all(...params);

  const total = payments.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const paginatedPayments = payments.slice(offset, offset + perPage);

  const enrichedPayments = paginatedPayments.map((p) => {
    p.metadata = parseJsonSafe(p.metadata);
    return p;
  });

  return {
    data: enrichedPayments,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

function getPaymentById(id) {
  const db = getDb();
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(id);

  if (!payment) {
    throw new NotFoundError('Payment not found');
  }

  payment.metadata = parseJsonSafe(payment.metadata);
  return payment;
}

function getPaymentStats(userId) {
  const db = getDb();

  let query = `
    SELECT
      COUNT(*) as total_payments,
      SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) as total_amount,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_count,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
      SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END) as refunded_amount,
      AVG(CASE WHEN status = 'completed' THEN amount ELSE NULL END) as avg_amount
    FROM payments
  `;
  const params = [];

  if (userId) {
    query += ' WHERE user_id = ?';
    params.push(userId);
  }

  const stats = db.prepare(query).get(...params);

  return {
    total_payments: stats.total_payments || 0,
    total_amount: Math.round((stats.total_amount || 0) * 100) / 100,
    completed_count: stats.completed_count || 0,
    failed_count: stats.failed_count || 0,
    pending_count: stats.pending_count || 0,
    refunded_amount: Math.round((stats.refunded_amount || 0) * 100) / 100,
    avg_amount: Math.round((stats.avg_amount || 0) * 100) / 100,
  };
}

function updatePayment(paymentId, updates) {
  const db = getDb();
  const now = formatDate();

  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
  if (!payment) {
    throw new NotFoundError('Payment not found');
  }

  const fields = [];
  const values = [];

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) {
    return getPaymentById(paymentId);
  }

  fields.push('updated_at = ?');
  values.push(now);
  values.push(paymentId);

  db.prepare(`UPDATE payments SET ${fields.join(', ')} WHERE id = ?`).run(...values);

  logger.info(`Payment updated: ${paymentId}`);
  return getPaymentById(paymentId);
}

const paymentService = {
  createPayment,
  processPayment,
  refundPayment,
  getPaymentById,
  getPaymentStats,
  updatePayment,
  listPayments,
};

module.exports = {
  paymentService,
  createPayment,
  processPayment,
  refundPayment,
  listPayments,
  getPaymentById,
  getPaymentStats,
  updatePayment,
  createPaymentSchema,
};
