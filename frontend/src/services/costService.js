import api from './api';
export default {
  getOverview: (days) => api.get('/analytics/costs', { params: { days } }),
};
