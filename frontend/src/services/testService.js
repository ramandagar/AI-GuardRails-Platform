import api from './api';

export const testService = {
  async createScenario(data) {
    const response = await api.post('/tests/scenarios', data);
    return response;
  },

  async getScenarios(params = {}) {
    const response = await api.get('/tests/scenarios', { params });
    return response;
  },

  async getScenario(id) {
    const response = await api.get(`/tests/scenarios/${id}`);
    return response;
  },

  async updateScenario(id, data) {
    const response = await api.put(`/tests/scenarios/${id}`, data);
    return response;
  },

  async deleteScenario(id) {
    const response = await api.delete(`/tests/scenarios/${id}`);
    return response;
  },

  async runScenario(id) {
    const response = await api.post(`/tests/scenarios/${id}/run`);
    return response;
  },

  async runAllTests(agentId) {
    const response = await api.post(`/tests/run-all/${agentId}`);
    return response;
  },

  async getTestResults(params = {}) {
    const response = await api.get('/tests/results', { params });
    return response;
  },
};
