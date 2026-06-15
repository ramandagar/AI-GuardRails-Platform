import { create } from 'zustand';
import { authService } from '../services/authService';

const useAuthStore = create((set, get) => ({
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  token: localStorage.getItem('token') || null,
  isAuthenticated: !!localStorage.getItem('token'),
  loading: false,
  error: null,

  async login(email, password) {
    set({ loading: true, error: null });
    try {
      const data = await authService.login(email, password);
      const { token, user } = data;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      set({ user, token, isAuthenticated: true, loading: false, error: null });
      return user;
    } catch (error) {
      set({ loading: false, error: error.message });
      throw error;
    }
  },

  async register(userData) {
    set({ loading: true, error: null });
    try {
      const data = await authService.register(userData);
      const { token, user } = data;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      set({ user, token, isAuthenticated: true, loading: false, error: null });
      return user;
    } catch (error) {
      set({ loading: false, error: error.message });
      throw error;
    }
  },

  logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    set({ user: null, token: null, isAuthenticated: false, error: null });
  },

  async checkAuth() {
    const token = get().token;
    if (!token) {
      set({ isAuthenticated: false, user: null, loading: false });
      return false;
    }

    set({ loading: true });
    try {
      const user = await authService.getMe();
      localStorage.setItem('user', JSON.stringify(user));
      set({ user, isAuthenticated: true, loading: false });
      return true;
    } catch {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      set({ user: null, token: null, isAuthenticated: false, loading: false });
      return false;
    }
  },

  async updateProfile(data) {
    set({ loading: true, error: null });
    try {
      const user = await authService.updateMe(data);
      localStorage.setItem('user', JSON.stringify(user));
      set({ user, loading: false });
      return user;
    } catch (error) {
      set({ loading: false, error: error.message });
      throw error;
    }
  },

  hasRole(role) {
    const user = get().user;
    if (!user) return false;
    if (role === 'admin') return user.role === 'admin';
    if (role === 'operator') return user.role === 'admin' || user.role === 'operator';
    return true;
  },

  clearError() {
    set({ error: null });
  },
}));

export default useAuthStore;
