import api from './api';
export default {
  list: (agentId) => api.get('/agents/' + agentId + '/versions'),
  save: (agentId, description) => api.post('/agents/' + agentId + '/versions', { description }),
  rollback: (agentId, version) => api.post('/agents/' + agentId + '/versions/' + version + '/rollback'),
};
