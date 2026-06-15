import api from './api';
export default {
  list: () => api.get('/feature-flags'),
  create: (data) => api.post('/feature-flags', data),
  toggle: (id, enabled) => api.patch('/feature-flags/' + id + '/toggle', { enabled }),
};
