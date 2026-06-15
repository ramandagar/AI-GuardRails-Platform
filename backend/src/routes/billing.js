const express = require('express');
const router = express.Router();
const { jwtAuth } = require('../middleware/auth');
const stripeService = require('../services/stripeService');
const logger = require('../utils/logger');

// GET /api/billing/plans - List available plans (public)
router.get('/plans', (req, res, next) => {
  try {
    const plans = stripeService.getPlans();
    res.json({
      success: true,
      data: plans,
      mock: stripeService.isMockMode(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/checkout - Create checkout session
router.post('/checkout', jwtAuth, async (req, res, next) => {
  try {
    const { plan } = req.body;
    if (!plan) {
      return res.status(400).json({
        success: false,
        error: 'Plan is required',
      });
    }

    const result = await stripeService.createCheckoutSession(
      req.user.userId,
      plan,
      req.user.email,
      req.user.name
    );

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/portal - Create billing portal session
router.post('/portal', jwtAuth, async (req, res, next) => {
  try {
    const result = await stripeService.createPortalSession(req.user.userId);
    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/billing/subscription - Get current subscription
router.get('/subscription', jwtAuth, (req, res, next) => {
  try {
    const subscription = stripeService.getSubscription(req.user.userId);
    res.json({
      success: true,
      data: subscription,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/cancel - Cancel subscription
router.post('/cancel', jwtAuth, async (req, res, next) => {
  try {
    const subscription = await stripeService.cancelSubscription(req.user.userId);
    res.json({
      success: true,
      data: subscription,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/webhook - Handle Stripe webhooks
// Note: This endpoint uses raw body parsing, handled separately in index.js
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    let event;

    if (stripeService.isMockMode()) {
      // In mock mode, accept the event directly
      event = req.body;
      logger.info('[MOCK] Webhook received:', event.type || 'unknown');
    } else {
      const signature = req.headers['stripe-signature'];
      event = stripeService.verifyWebhookSignature(req.body, signature);
    }

    // Handle the event
    switch (event.type) {
      case 'checkout.session.completed':
        await stripeService.handleCheckoutCompleted(event.data.object);
        break;
      case 'customer.subscription.updated':
        await stripeService.handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await stripeService.handleSubscriptionDeleted(event.data.object);
        break;
      case 'invoice.payment_failed':
        await stripeService.handleInvoicePaymentFailed(event.data.object);
        break;
      default:
        logger.info(`Unhandled webhook event type: ${event.type}`);
    }

    res.json({ received: true });
  } catch (err) {
    logger.error('Webhook error:', err.message);
    res.status(400).json({
      success: false,
      error: err.message,
    });
  }
});

// POST /api/billing/mock-activate - Mock activate a plan (for demo/testing)
router.post('/mock-activate', jwtAuth, async (req, res, next) => {
  try {
    if (!stripeService.isMockMode()) {
      return res.status(400).json({
        success: false,
        error: 'Mock activation only available in mock mode',
      });
    }

    const { plan } = req.body;
    if (!plan || plan === 'free') {
      return res.status(400).json({
        success: false,
        error: 'Valid plan is required',
      });
    }

    // Simulate checkout by creating subscription directly
    const result = await stripeService.createCheckoutSession(
      req.user.userId,
      plan,
      req.user.email,
      req.user.name
    );

    res.json({
      success: true,
      data: {
        ...result,
        message: `Mock ${plan} plan activated successfully`,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
