import api from './api';
export default {
  list: () => api.get('/webhooks'),
  create: (data) => api.post('/webhooks', data),
  delete: (id) => api.delete('/webhooks/' + id),
  getDeliveries: (id) => api.get('/webhooks/' + id + '/deliveries'),
};
