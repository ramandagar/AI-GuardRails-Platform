import { create } from 'zustand';

const useAppStore = create((set, get) => ({
  sidebarCollapsed: false,
  notifications: [],
  roleView: localStorage.getItem('roleView') || 'admin',
  pageTitle: 'Dashboard',
  breadcrumbs: [],

  toggleSidebar() {
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed }));
  },

  setSidebarCollapsed(collapsed) {
    set({ sidebarCollapsed: collapsed });
  },

  addNotification(notification) {
    const id = Date.now();
    const newNotification = {
      id,
      type: 'info',
      ...notification,
      timestamp: new Date().toISOString(),
      read: false,
    };
    set((state) => ({
      notifications: [newNotification, ...state.notifications],
    }));

    setTimeout(() => {
      get().removeNotification(id);
    }, 5000);

    return id;
  },

  removeNotification(id) {
    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    }));
  },

  markNotificationRead(id) {
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  },

  clearNotifications() {
    set({ notifications: [] });
  },

  setRoleView(role) {
    localStorage.setItem('roleView', role);
    set({ roleView: role });
  },

  setPageTitle(title) {
    set({ pageTitle: title });
  },

  setBreadcrumbs(breadcrumbs) {
    set({ breadcrumbs });
  },
}));

export default useAppStore;
