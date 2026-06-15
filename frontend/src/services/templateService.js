import api from './api';
export default {
  list: (filters) => api.get('/templates', { params: filters }),
  get: (id) => api.get('/templates/' + id),
  create: (data) => api.post('/templates', data),
  fork: (id) => api.post('/templates/' + id + '/fork'),
};
