import api from './api';
export default {
  listEnvironments: () => api.get('/deployments/environments'),
  createEnvironment: (data) => api.post('/deployments/environments', data),
  promote: (agentId, from, to) => api.post('/deployments/promote', { agent_id: agentId, from_env: from, to_env: to }),
  getHistory: (agentId) => api.get('/deployments/history/' + agentId),
};
