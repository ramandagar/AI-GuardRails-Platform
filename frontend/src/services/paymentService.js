import api from './api';

export const paymentService = {
  async createPayment(data) {
    const response = await api.post('/payments', data);
    return response;
  },

  async getPayments(params = {}) {
    const response = await api.get('/payments', { params });
    return response;
  },

  async getPayment(id) {
    const response = await api.get(`/payments/${id}`);
    return response;
  },

  async processPayment(id) {
    const response = await api.post(`/payments/${id}/process`);
    return response;
  },

  async refundPayment(id, data = {}) {
    const response = await api.post(`/payments/${id}/refund`, data);
    return response;
  },

  async getPaymentStats() {
    const response = await api.get('/payments/stats/overview');
    return response;
  },
};
