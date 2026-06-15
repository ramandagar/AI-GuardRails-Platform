import api from './api';
export default {
  get: (resourceType, resourceId) => api.get('/comments/' + resourceType + '/' + resourceId),
  add: (data) => api.post('/comments', data),
  delete: (id) => api.delete('/comments/' + id),
};
