import api from './api';
export default {
  list: (filters) => api.get('/notifications', { params: filters }),
  markRead: (id) => api.post('/notifications/' + id + '/read'),
  markAllRead: () => api.post('/notifications/read-all'),
};
