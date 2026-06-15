import api from './api';

export const authService = {
  async login(email, password) {
    const result = await api.post('/auth/login', { email, password });
    return result;
  },

  async register(data) {
    const result = await api.post('/auth/register', data);
    return result;
  },

  async getMe() {
    const result = await api.get('/auth/me');
    return result;
  },

  async updateMe(data) {
    const result = await api.put('/auth/me', data);
    return result;
  },

  async changePassword(currentPassword, newPassword) {
    const result = await api.post('/auth/change-password', { currentPassword, newPassword });
    return result;
  },
};
