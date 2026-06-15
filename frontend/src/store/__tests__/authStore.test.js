import { describe, it, expect, vi, beforeEach } from 'vitest';
import useAuthStore from '../authStore';
import { authService } from '../../services/authService';

// Mock the authService module
vi.mock('../../services/authService', () => ({
  authService: {
    login: vi.fn(),
    register: vi.fn(),
    getMe: vi.fn(),
    updateMe: vi.fn(),
  },
}));

describe('authStore', () => {
  beforeEach(() => {
    // Clear localStorage
    localStorage.clear();
    // Reset the store to initial state (no token in localStorage)
    useAuthStore.setState({
      user: null,
      token: null,
      isAuthenticated: false,
      loading: false,
      error: null,
    });
    vi.clearAllMocks();
  });

  describe('initial state', () => {
    it('has correct default state', () => {
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.token).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.loading).toBe(false);
      expect(state.error).toBeNull();
    });
  });

  describe('login', () => {
    it('sets user and token on successful login', async () => {
      const mockUser = { id: '1', email: 'test@example.com', role: 'admin' };
      const mockToken = 'jwt-token-123';
      authService.login.mockResolvedValue({ user: mockUser, token: mockToken });

      await useAuthStore.getState().login('test@example.com', 'password');

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.token).toBe(mockToken);
      expect(state.isAuthenticated).toBe(true);
      expect(state.loading).toBe(false);
      expect(state.error).toBeNull();
      expect(localStorage.getItem('token')).toBe(mockToken);
      expect(JSON.parse(localStorage.getItem('user'))).toEqual(mockUser);
    });

    it('sets error on failed login', async () => {
      authService.login.mockRejectedValue(new Error('Invalid credentials'));

      await expect(
        useAuthStore.getState().login('bad@example.com', 'wrong')
      ).rejects.toThrow('Invalid credentials');

      const state = useAuthStore.getState();
      expect(state.loading).toBe(false);
      expect(state.error).toBe('Invalid credentials');
      expect(state.isAuthenticated).toBe(false);
      expect(state.user).toBeNull();
    });

    it('sets loading to true during login', async () => {
      let resolveLogin;
      authService.login.mockImplementation(
        () => new Promise((resolve) => { resolveLogin = resolve; })
      );

      const loginPromise = useAuthStore.getState().login('test@example.com', 'password');

      // Check loading state immediately after calling login
      expect(useAuthStore.getState().loading).toBe(true);
      expect(useAuthStore.getState().error).toBeNull();

      // Resolve the promise
      resolveLogin({ user: { id: '1' }, token: 'tok' });
      await loginPromise;

      expect(useAuthStore.getState().loading).toBe(false);
    });

    it('calls authService.login with correct arguments', async () => {
      authService.login.mockResolvedValue({ user: { id: '1' }, token: 'tok' });
      await useAuthStore.getState().login('user@test.com', 'pass123');
      expect(authService.login).toHaveBeenCalledWith('user@test.com', 'pass123');
    });
  });

  describe('logout', () => {
    it('clears user and token', () => {
      // Set up authenticated state
      useAuthStore.setState({
        user: { id: '1', email: 'test@test.com' },
        token: 'some-token',
        isAuthenticated: true,
      });
      localStorage.setItem('token', 'some-token');
      localStorage.setItem('user', JSON.stringify({ id: '1' }));

      useAuthStore.getState().logout();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.token).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.error).toBeNull();
      expect(localStorage.getItem('token')).toBeNull();
      expect(localStorage.getItem('user')).toBeNull();
    });
  });

  describe('checkAuth', () => {
    it('returns false and sets unauthenticated when no token', async () => {
      const result = await useAuthStore.getState().checkAuth();

      expect(result).toBe(false);
      const state = useAuthStore.getState();
      expect(state.isAuthenticated).toBe(false);
      expect(state.user).toBeNull();
    });

    it('returns true and sets user when token is valid', async () => {
      const mockUser = { id: '1', email: 'test@test.com', role: 'admin' };
      useAuthStore.setState({ token: 'valid-token' });
      authService.getMe.mockResolvedValue(mockUser);

      const result = await useAuthStore.getState().checkAuth();

      expect(result).toBe(true);
      const state = useAuthStore.getState();
      expect(state.isAuthenticated).toBe(true);
      expect(state.user).toEqual(mockUser);
      expect(state.loading).toBe(false);
      expect(localStorage.getItem('user')).toBe(JSON.stringify(mockUser));
    });

    it('clears auth state when token is invalid', async () => {
      useAuthStore.setState({ token: 'invalid-token' });
      authService.getMe.mockRejectedValue(new Error('Unauthorized'));

      const result = await useAuthStore.getState().checkAuth();

      expect(result).toBe(false);
      const state = useAuthStore.getState();
      expect(state.isAuthenticated).toBe(false);
      expect(state.user).toBeNull();
      expect(state.token).toBeNull();
      expect(localStorage.getItem('token')).toBeNull();
    });
  });

  describe('hasRole', () => {
    it('returns false when no user', () => {
      expect(useAuthStore.getState().hasRole('admin')).toBe(false);
    });

    it('returns true for admin user checking admin role', () => {
      useAuthStore.setState({ user: { id: '1', role: 'admin' } });
      expect(useAuthStore.getState().hasRole('admin')).toBe(true);
    });

    it('returns false for non-admin user checking admin role', () => {
      useAuthStore.setState({ user: { id: '1', role: 'viewer' } });
      expect(useAuthStore.getState().hasRole('admin')).toBe(false);
    });

    it('returns true for admin user checking operator role', () => {
      useAuthStore.setState({ user: { id: '1', role: 'admin' } });
      expect(useAuthStore.getState().hasRole('operator')).toBe(true);
    });

    it('returns true for operator user checking operator role', () => {
      useAuthStore.setState({ user: { id: '1', role: 'operator' } });
      expect(useAuthStore.getState().hasRole('operator')).toBe(true);
    });

    it('returns true for any user checking viewer role', () => {
      useAuthStore.setState({ user: { id: '1', role: 'viewer' } });
      expect(useAuthStore.getState().hasRole('viewer')).toBe(true);
    });
  });

  describe('clearError', () => {
    it('clears the error state', () => {
      useAuthStore.setState({ error: 'Some error' });
      useAuthStore.getState().clearError();
      expect(useAuthStore.getState().error).toBeNull();
    });
  });

  describe('register', () => {
    it('sets user and token on successful registration', async () => {
      const mockUser = { id: '1', email: 'new@test.com', role: 'viewer' };
      const mockToken = 'new-token';
      authService.register.mockResolvedValue({ user: mockUser, token: mockToken });

      await useAuthStore.getState().register({ email: 'new@test.com', password: 'pass', name: 'New' });

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.token).toBe(mockToken);
      expect(state.isAuthenticated).toBe(true);
      expect(state.loading).toBe(false);
    });

    it('sets error on failed registration', async () => {
      authService.register.mockRejectedValue(new Error('Email already exists'));

      await expect(
        useAuthStore.getState().register({ email: 'dup@test.com', password: 'pass' })
      ).rejects.toThrow('Email already exists');

      expect(useAuthStore.getState().error).toBe('Email already exists');
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
    });
  });

  describe('updateProfile', () => {
    it('updates user on success', async () => {
      const existingUser = { id: '1', email: 'test@test.com', name: 'Old' };
      const updatedUser = { id: '1', email: 'test@test.com', name: 'New' };
      useAuthStore.setState({ user: existingUser, token: 'tok', isAuthenticated: true });
      authService.updateMe.mockResolvedValue(updatedUser);

      await useAuthStore.getState().updateProfile({ name: 'New' });

      expect(useAuthStore.getState().user).toEqual(updatedUser);
      expect(JSON.parse(localStorage.getItem('user'))).toEqual(updatedUser);
    });

    it('sets error on failed profile update', async () => {
      useAuthStore.setState({ user: { id: '1' }, token: 'tok' });
      authService.updateMe.mockRejectedValue(new Error('Update failed'));

      await expect(
        useAuthStore.getState().updateProfile({ name: 'New' })
      ).rejects.toThrow('Update failed');

      expect(useAuthStore.getState().error).toBe('Update failed');
    });
  });
});
