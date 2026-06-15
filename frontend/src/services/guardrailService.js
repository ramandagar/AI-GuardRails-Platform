import api from './api';

export const guardrailService = {
  async createGuardrail(data) {
    const response = await api.post('/guardrails', data);
    return response;
  },

  async getGuardrails(params = {}) {
    const response = await api.get('/guardrails', { params });
    return response;
  },

  async getGuardrail(id) {
    const response = await api.get(`/guardrails/${id}`);
    return response;
  },

  async updateGuardrail(id, data) {
    const response = await api.put(`/guardrails/${id}`, data);
    return response;
  },

  async deleteGuardrail(id) {
    const response = await api.delete(`/guardrails/${id}`);
    return response;
  },

  async toggleGuardrail(id, isActive) {
    const response = await api.patch(`/guardrails/${id}/toggle`, { is_active: isActive });
    return response;
  },
};
