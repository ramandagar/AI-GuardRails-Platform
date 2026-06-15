const { initializeDatabase, closeDb } = require('../../src/config/database');
const { initializeSchema } = require('../../src/models/schema');
const { createPayment, processPayment, refundPayment, getPaymentById, getPaymentStats, updatePayment } = require('../../src/services/paymentService');
const { createUser } = require('../../src/services/userService');

let testUserId;

beforeAll(async () => {
  process.env.DB_PATH = ':memory:';
  const db = initializeDatabase();
  initializeSchema(db);
  const user = await createUser({ email: 'paytest@test.com', password: 'test123', name: 'Pay Test', role: 'admin' });
  testUserId = user.id;
});

afterAll(() => {
  closeDb();
});

describe('Mock Payment Service', () => {
  describe('createPayment', () => {
    test('should create a pending payment', () => {
      const payment = createPayment(testUserId, {
        amount: 29.99, currency: 'USD', payment_method: 'mock_card', description: 'Pro Plan',
      });
      expect(payment).toBeDefined();
      expect(payment.amount).toBe(29.99);
      expect(payment.status).toBe('pending');
    });

    test('should reject negative amounts', () => {
      expect(() => {
        createPayment(testUserId, { amount: -10, currency: 'USD', payment_method: 'mock_card' });
      }).toThrow();
    });

    test('should reject zero amounts', () => {
      expect(() => {
        createPayment(testUserId, { amount: 0, currency: 'USD', payment_method: 'mock_card' });
      }).toThrow();
    });
  });

  describe('processPayment', () => {
    test('should process and return completed or failed', () => {
      const payment = createPayment(testUserId, { amount: 50, currency: 'USD', payment_method: 'mock_card', description: 'Test' });
      const result = processPayment(payment.id);
      expect(['completed', 'failed']).toContain(result.status);
    });
  });

  describe('refundPayment', () => {
    test('should refund a completed payment', () => {
      const payment = createPayment(testUserId, { amount: 50, currency: 'USD', payment_method: 'mock_card', description: 'Ref' });
      updatePayment(payment.id, { status: 'completed' });
      const refund = refundPayment(payment.id, 'Customer request');
      expect(refund.status).toBe('refunded');
    });

    test('should not refund pending payment', () => {
      const payment = createPayment(testUserId, { amount: 50, currency: 'USD', payment_method: 'mock_card', description: 'Pend' });
      expect(() => refundPayment(payment.id, 'No')).toThrow();
    });
  });

  describe('paymentStats', () => {
    test('should calculate statistics', () => {
      createPayment(testUserId, { amount: 50, currency: 'USD', payment_method: 'mock_card', description: 'T1' });
      createPayment(testUserId, { amount: 100, currency: 'USD', payment_method: 'mock_bank', description: 'T2' });
      const stats = getPaymentStats(testUserId);
      expect(stats.total_payments).toBeGreaterThanOrEqual(2);
    });
  });
});
