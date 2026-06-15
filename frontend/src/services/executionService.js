import api from './api';

export const executionService = {
  async createExecution(data) {
    const response = await api.post('/executions', data);
    return response;
  },

  async getExecutions(params = {}) {
    const response = await api.get('/executions', { params });
    return response;
  },

  async getExecution(id) {
    const response = await api.get(`/executions/${id}`);
    return response;
  },

  async addStep(id, stepData) {
    const response = await api.post(`/executions/${id}/step`, stepData);
    return response;
  },

  async completeExecution(id, data) {
    const response = await api.post(`/executions/${id}/complete`, data);
    return response;
  },

  async abortExecution(id, data) {
    const response = await api.post(`/executions/${id}/abort`, data);
    return response;
  },
};
