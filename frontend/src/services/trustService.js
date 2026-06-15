import api from './api';

export const trustService = {
  async getTrustScore(agentId) {
    const response = await api.get(`/trust/${agentId}`);
    return response;
  },

  async calculateTrustScore(agentId) {
    const response = await api.post(`/trust/${agentId}/calculate`);
    return response;
  },

  async getAllTrustScores(params = {}) {
    const response = await api.get('/trust', { params });
    return response;
  },

  async getTrustHistory(agentId, params = {}) {
    const response = await api.get(`/trust/${agentId}/history`, { params });
    return response;
  },
};
