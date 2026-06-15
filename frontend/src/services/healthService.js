import api from './api';
export default {
  getLatest: (agentId) => api.get('/agents/' + agentId + '/health'),
  getHistory: (agentId) => api.get('/agents/' + agentId + '/health?history=true'),
  check: (agentId) => api.post('/agents/' + agentId + '/health/check'),
};
