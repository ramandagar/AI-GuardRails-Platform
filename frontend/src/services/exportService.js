import api from './api';
export default {
  exportCSV: (table) => api.get('/export/' + table + '?format=csv', { responseType: 'blob' }),
  exportJSON: (table) => api.get('/export/' + table + '?format=json'),
};
