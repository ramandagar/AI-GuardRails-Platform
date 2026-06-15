import api from './api';
export default {
  getProviders: () => api.get('/llm/providers'),
  call: (messages, config) => api.post('/llm/call', { messages, config }),
  stream: (messages, config) => api.post('/llm/stream', { messages, config }),
};
