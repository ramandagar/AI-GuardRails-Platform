import api from './api';
export default {
  getDashboard: () => api.get('/security/dashboard'),
  scanPII: () => api.get('/security/scan-pii'),
  listApiKeys: () => api.get('/security/api-keys'),
  createApiKey: (name, rateLimit) => api.post('/security/api-keys', { name, rateLimit }),
  revokeApiKey: (id) => api.delete('/security/api-keys/' + id),
  listSessions: () => api.get('/security/sessions'),
  revokeSession: (id) => api.delete('/security/sessions/' + id),
};
