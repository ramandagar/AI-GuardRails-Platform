import api from './api';

export const agentService = {
  async createAgent(data) {
    const response = await api.post('/agents', data);
    return response;
  },

  async getAgents(params = {}) {
    const response = await api.get('/agents', { params });
    return response;
  },

  async getAgent(id) {
    const response = await api.get(`/agents/${id}`);
    return response;
  },

  async updateAgent(id, data) {
    const response = await api.put(`/agents/${id}`, data);
    return response;
  },

  async deleteAgent(id) {
    const response = await api.delete(`/agents/${id}`);
    return response;
  },
};
