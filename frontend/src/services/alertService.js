import api from './api';
export default {
  listRules: () => api.get('/alerts/rules'),
  createRule: (data) => api.post('/alerts/rules', data),
  getEvents: (filters) => api.get('/alerts/events', { params: filters }),
  acknowledge: (id) => api.post('/alerts/events/' + id + '/acknowledge'),
};
