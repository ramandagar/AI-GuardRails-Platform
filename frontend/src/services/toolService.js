import api from './api';
export default {
  list: (filters) => api.get('/tools/custom', { params: filters }),
  get: (id) => api.get('/tools/custom/' + id),
  create: (data) => api.post('/tools/custom', data),
  update: (id, data) => api.put('/tools/custom/' + id, data),
  delete: (id) => api.delete('/tools/custom/' + id),
  execute: (id, input) => api.post('/tools/custom/' + id + '/execute', { input }),
};
