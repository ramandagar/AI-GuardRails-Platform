import api from './api';
export default {
  list: () => api.get('/teams'),
  create: (data) => api.post('/teams', data),
  getMembers: (teamId) => api.get('/teams/' + teamId + '/members'),
  addMember: (teamId, userId, role) => api.post('/teams/' + teamId + '/members', { user_id: userId, role }),
  removeMember: (teamId, userId) => api.delete('/teams/' + teamId + '/members/' + userId),
};
