const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError } = require('../utils/errors');

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Stripe price IDs (set these in .env or use defaults for mock mode)
const PRICE_IDS = {
  starter: process.env.STRIPE_STARTER_PRICE_ID || 'price_starter_mock',
  professional: process.env.STRIPE_PROFESSIONAL_PRICE_ID || 'price_professional_mock',
  enterprise: process.env.STRIPE_ENTERPRISE_PRICE_ID || 'price_enterprise_mock',
};

// Plan details
const PLANS = {
  free: {
    id: 'free',
    name: 'Free',
    price: 0,
    currency: 'usd',
    interval: 'month',
    features: [
      'Up to 3 agents',
      '100 guardrail checks/day',
      'Basic guardrails (PII, prompt injection)',
      '7-day data retention',
      'Community support',
      '1 team member',
    ],
    limits: {
      agents: 3,
      checksPerDay: 100,
      checksPerMonth: null,
      dataRetentionDays: 7,
      teamMembers: 1,
    },
    hasTrustGraph: false,
    hasAINative: false,
    stripePriceId: null,
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    price: 9900, // $99.00 in cents
    currency: 'usd',
    interval: 'month',
    features: [
      'Up to 10 agents',
      '10,000 guardrail checks/month',
      'All guardrails',
      '30-day data retention',
      'Email support',
      '3 team members',
      'Trust graph (basic)',
      'Memory Shield',
      'Agent Identity',
    ],
    limits: {
      agents: 10,
      checksPerDay: null,
      checksPerMonth: 10000,
      dataRetentionDays: 30,
      teamMembers: 3,
    },
    hasTrustGraph: true,
    hasAINative: true,
    stripePriceId: PRICE_IDS.starter,
  },
  professional: {
    id: 'professional',
    name: 'Professional',
    price: 49900, // $499.00 in cents
    currency: 'usd',
    interval: 'month',
    features: [
      'Up to 50 agents',
      '100,000 guardrail checks/month',
      'All guardrails + custom rules',
      '90-day data retention',
      'Priority support',
      '10 team members',
      'Full trust graph',
      'All AI-native features',
      'Incident replay',
      'Model safety gate',
      'Action termination',
    ],
    limits: {
      agents: 50,
      checksPerDay: null,
      checksPerMonth: 100000,
      dataRetentionDays: 90,
      teamMembers: 10,
    },
    hasTrustGraph: true,
    hasAINative: true,
    stripePriceId: PRICE_IDS.professional,
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    price: null, // Custom pricing
    currency: 'usd',
    interval: 'month',
    features: [
      'Unlimited agents',
      'Unlimited checks',
      'All features',
      '1-year data retention',
      'Dedicated support',
      'Unlimited team members',
      'SSO/SAML',
      'Custom integrations',
      'SLA guarantee',
      'On-premise option',
    ],
    limits: {
      agents: -1,
      checksPerDay: -1,
      checksPerMonth: -1,
      dataRetentionDays: 365,
      teamMembers: -1,
    },
    hasTrustGraph: true,
    hasAINative: true,
    stripePriceId: PRICE_IDS.enterprise,
  },
};

let stripe = null;

function getStripe() {
  if (stripe) return stripe;

  if (STRIPE_SECRET_KEY) {
    try {
      const Stripe = require('stripe');
      stripe = new Stripe(STRIPE_SECRET_KEY);
      logger.info('Stripe initialized with real API key');
      return stripe;
    } catch (err) {
      logger.error('Failed to initialize Stripe:', err.message);
    }
  }

  logger.info('Stripe running in MOCK mode (no STRIPE_SECRET_KEY set)');
  return null;
}

function isMockMode() {
  return !STRIPE_SECRET_KEY;
}

// Create subscriptions table
function initializeTable() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      plan TEXT NOT NULL DEFAULT 'free',
      status TEXT DEFAULT 'active',
      current_period_start TEXT,
      current_period_end TEXT,
      cancel_at_period_end INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);
  logger.info('Subscriptions table initialized');
}

// Create or get Stripe customer for a user
async function createOrGetCustomer(userId, email, name) {
  const db = getDb();

  // Check if customer already exists
  const existing = db.prepare(
    'SELECT * FROM subscriptions WHERE user_id = ? AND stripe_customer_id IS NOT NULL'
  ).get(userId);

  if (existing && existing.stripe_customer_id && !isMockMode()) {
    return existing.stripe_customer_id;
  }

  if (isMockMode()) {
    const mockCustomerId = `cus_mock_${userId.substring(0, 8)}`;
    return mockCustomerId;
  }

  const stripeClient = getStripe();
  const customer = await stripeClient.customers.create({
    email,
    name,
    metadata: { userId },
  });

  logger.info(`Stripe customer created: ${customer.id} for user ${userId}`);
  return customer.id;
}

// Create checkout session
async function createCheckoutSession(userId, planId, email, name) {
  const plan = PLANS[planId];
  if (!plan) {
    throw new ValidationError(`Invalid plan: ${planId}`);
  }

  if (planId === 'free') {
    throw new ValidationError('Cannot checkout for free plan');
  }

  if (planId === 'enterprise') {
    throw new ValidationError('Enterprise plan requires contacting sales');
  }

  const customerId = await createOrGetCustomer(userId, email, name);

  if (isMockMode()) {
    // Mock mode: simulate checkout session
    const mockSessionId = `cs_mock_${generateId().substring(0, 12)}`;
    const mockSubId = `sub_mock_${generateId().substring(0, 12)}`;

    // Create subscription directly in mock mode
    const db = getDb();
    const now = formatDate();
    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const existingSub = db.prepare('SELECT * FROM subscriptions WHERE user_id = ?').get(userId);

    if (existingSub) {
      db.prepare(`
        UPDATE subscriptions
        SET plan = ?, status = 'active', stripe_customer_id = ?,
            stripe_subscription_id = ?, cancel_at_period_end = 0,
            current_period_start = ?, current_period_end = ?, updated_at = ?
        WHERE user_id = ?
      `).run(planId, customerId, mockSubId, now, periodEnd.toISOString(), now, userId);
    } else {
      const subId = generateId();
      db.prepare(`
        INSERT INTO subscriptions (id, user_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_start, current_period_end, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
      `).run(subId, userId, customerId, mockSubId, planId, now, periodEnd.toISOString(), now, now);
    }

    logger.info(`[MOCK] Checkout session created for user ${userId}, plan: ${planId}`);

    return {
      sessionId: mockSessionId,
      url: `${FRONTEND_URL}/billing?mock_checkout=success&plan=${planId}`,
      mock: true,
    };
  }

  // Real Stripe checkout
  const stripeClient = getStripe();
  const session = await stripeClient.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [
      {
        price: plan.stripePriceId,
        quantity: 1,
      },
    ],
    success_url: `${FRONTEND_URL}/billing?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${FRONTEND_URL}/pricing`,
    metadata: {
      userId,
      planId,
    },
  });

  logger.info(`Stripe checkout session created: ${session.id} for user ${userId}`);
  return {
    sessionId: session.id,
    url: session.url,
    mock: false,
  };
}

// Handle checkout session completed
async function handleCheckoutCompleted(session) {
  const db = getDb();
  const userId = session.metadata.userId;
  const planId = session.metadata.planId;
  const customerId = session.customer;
  const subscriptionId = session.subscription;

  const now = formatDate();
  const periodEnd = new Date();
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  const existingSub = db.prepare('SELECT * FROM subscriptions WHERE user_id = ?').get(userId);

  if (existingSub) {
    db.prepare(`
      UPDATE subscriptions
      SET plan = ?, status = 'active', stripe_customer_id = ?,
          stripe_subscription_id = ?, cancel_at_period_end = 0,
          current_period_start = ?, current_period_end = ?, updated_at = ?
      WHERE user_id = ?
    `).run(planId, customerId, subscriptionId, now, periodEnd.toISOString(), now, userId);
  } else {
    const subId = generateId();
    db.prepare(`
      INSERT INTO subscriptions (id, user_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_start, current_period_end, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
    `).run(subId, userId, customerId, subscriptionId, planId, now, periodEnd.toISOString(), now, now);
  }

  logger.info(`Subscription activated for user ${userId}: plan=${planId}`);
}

// Handle subscription updated
async function handleSubscriptionUpdated(stripeSubscription) {
  const db = getDb();
  const subscription = db.prepare(
    'SELECT * FROM subscriptions WHERE stripe_subscription_id = ?'
  ).get(stripeSubscription.id);

  if (!subscription) {
    logger.warn(`Subscription not found for Stripe ID: ${stripeSubscription.id}`);
    return;
  }

  const status = mapStripeStatus(stripeSubscription.status);
  const cancelAtPeriodEnd = stripeSubscription.cancel_at_period_end ? 1 : 0;

  db.prepare(`
    UPDATE subscriptions
    SET status = ?, cancel_at_period_end = ?, updated_at = ?
    WHERE stripe_subscription_id = ?
  `).run(status, cancelAtPeriodEnd, formatDate(), stripeSubscription.id);

  logger.info(`Subscription updated: ${stripeSubscription.id}, status=${status}`);
}

// Handle subscription deleted
async function handleSubscriptionDeleted(stripeSubscription) {
  const db = getDb();
  db.prepare(`
    UPDATE subscriptions
    SET status = 'canceled', plan = 'free', updated_at = ?
    WHERE stripe_subscription_id = ?
  `).run(formatDate(), stripeSubscription.id);

  logger.info(`Subscription canceled: ${stripeSubscription.id}`);
}

// Handle invoice payment failed
async function handleInvoicePaymentFailed(invoice) {
  const db = getDb();
  const subscriptionId = invoice.subscription;

  if (subscriptionId) {
    db.prepare(`
      UPDATE subscriptions
      SET status = 'past_due', updated_at = ?
      WHERE stripe_subscription_id = ?
    `).run(formatDate(), subscriptionId);

    logger.warn(`Payment failed for subscription: ${subscriptionId}`);
  }
}

// Map Stripe status to our status
function mapStripeStatus(stripeStatus) {
  const statusMap = {
    active: 'active',
    past_due: 'past_due',
    unpaid: 'unpaid',
    canceled: 'canceled',
    incomplete: 'incomplete',
    incomplete_expired: 'canceled',
    trialing: 'trialing',
    paused: 'paused',
  };
  return statusMap[stripeStatus] || 'active';
}

// Get current subscription for a user
function getSubscription(userId) {
  const db = getDb();
  const subscription = db.prepare(
    'SELECT * FROM subscriptions WHERE user_id = ?'
  ).get(userId);

  if (!subscription) {
    return {
      user_id: userId,
      plan: 'free',
      status: 'active',
      cancel_at_period_end: 0,
      current_period_start: null,
      current_period_end: null,
    };
  }

  return subscription;
}

// Cancel subscription
async function cancelSubscription(userId) {
  const db = getDb();
  const subscription = db.prepare(
    'SELECT * FROM subscriptions WHERE user_id = ?'
  ).get(userId);

  if (!subscription || subscription.plan === 'free') {
    throw new ValidationError('No active subscription to cancel');
  }

  if (isMockMode()) {
    db.prepare(`
      UPDATE subscriptions
      SET cancel_at_period_end = 1, updated_at = ?
      WHERE user_id = ?
    `).run(formatDate(), userId);

    logger.info(`[MOCK] Subscription marked for cancellation for user ${userId}`);
    return getSubscription(userId);
  }

  const stripeClient = getStripe();
  if (subscription.stripe_subscription_id) {
    await stripeClient.subscriptions.update(subscription.stripe_subscription_id, {
      cancel_at_period_end: true,
    });
  }

  db.prepare(`
    UPDATE subscriptions
    SET cancel_at_period_end = 1, updated_at = ?
    WHERE user_id = ?
  `).run(formatDate(), userId);

  logger.info(`Subscription marked for cancellation for user ${userId}`);
  return getSubscription(userId);
}

// Create billing portal session
async function createPortalSession(userId) {
  const db = getDb();
  const subscription = db.prepare(
    'SELECT * FROM subscriptions WHERE user_id = ?'
  ).get(userId);

  if (!subscription || !subscription.stripe_customer_id) {
    throw new ValidationError('No billing information found');
  }

  if (isMockMode()) {
    return {
      url: `${FRONTEND_URL}/billing?mock_portal=true`,
      mock: true,
    };
  }

  const stripeClient = getStripe();
  const session = await stripeClient.billingPortal.sessions.create({
    customer: subscription.stripe_customer_id,
    return_url: `${FRONTEND_URL}/billing`,
  });

  return {
    url: session.url,
    mock: false,
  };
}

// Verify webhook signature
function verifyWebhookSignature(payload, signature) {
  if (isMockMode()) {
    return null;
  }

  const stripeClient = getStripe();
  try {
    return stripeClient.webhooks.constructEvent(
      payload,
      signature,
      STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    logger.error('Webhook signature verification failed:', err.message);
    throw new ValidationError('Invalid webhook signature');
  }
}

// Get available plans
function getPlans() {
  return Object.values(PLANS);
}

const stripeService = {
  initializeTable,
  createCheckoutSession,
  createPortalSession,
  getSubscription,
  cancelSubscription,
  getPlans,
  verifyWebhookSignature,
  handleCheckoutCompleted,
  handleSubscriptionUpdated,
  handleSubscriptionDeleted,
  handleInvoicePaymentFailed,
  isMockMode,
  PLANS,
};

module.exports = {
  stripeService,
  initializeTable,
  createCheckoutSession,
  createPortalSession,
  getSubscription,
  cancelSubscription,
  getPlans,
  verifyWebhookSignature,
  handleCheckoutCompleted,
  handleSubscriptionUpdated,
  handleSubscriptionDeleted,
  handleInvoicePaymentFailed,
  isMockMode,
  PLANS,
};
