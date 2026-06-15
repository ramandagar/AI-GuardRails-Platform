import api from './api';

export const billingService = {
  // Get available plans
  async getPlans() {
    const response = await api.get('/billing/plans');
    return response;
  },

  // Create checkout session
  async createCheckout(plan) {
    const response = await api.post('/billing/checkout', { plan });
    return response;
  },

  // Create billing portal session
  async createPortal() {
    const response = await api.post('/billing/portal');
    return response;
  },

  // Get current subscription
  async getSubscription() {
    const response = await api.get('/billing/subscription');
    return response;
  },

  // Cancel subscription
  async cancelSubscription() {
    const response = await api.post('/billing/cancel');
    return response;
  },

  // Mock activate a plan (for demo/testing)
  async mockActivate(plan) {
    const response = await api.post('/billing/mock-activate', { plan });
    return response;
  },
};

export default billingService;
