import { create } from 'zustand';

const MAX_EVENTS = 200;

const useMonitoringStore = create((set, get) => ({
  connected: false,
  reconnecting: false,
  reconnectAttempt: 0,
  latency: 0,
  events: [],
  activeAgents: [],
  stats: {
    eventsPerMin: 0,
    activeAgents: 0,
    guardrailsTriggered: 0,
    errors: 0,
    totalEvents: 0,
    uptime: 0,
  },
  filters: {
    eventType: null,
    agentId: null,
    timeRange: null,
  },
  paused: false,
  alerts: [],

  // Connection state
  setConnected(connected) {
    set({ connected });
  },
  setReconnecting(reconnecting, attempt = 0) {
    set({ reconnecting, reconnectAttempt: attempt });
  },
  setLatency(latency) {
    set({ latency });
  },

  // Events
  addEvent(event) {
    const { paused } = get();
    if (paused) return;

    const enrichedEvent = {
      id: event.id || `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: event.timestamp || new Date().toISOString(),
      type: event.type || 'info',
      agentId: event.agentId || null,
      agentName: event.agentName || 'Unknown',
      message: event.message || '',
      details: event.details || null,
      severity: event.severity || 'info',
      ...event,
    };

    set((state) => ({
      events: [enrichedEvent, ...state.events].slice(0, MAX_EVENTS),
      stats: {
        ...state.stats,
        totalEvents: state.stats.totalEvents + 1,
        errors: enrichedEvent.type === 'error'
          ? state.stats.errors + 1
          : state.stats.errors,
        guardrailsTriggered: enrichedEvent.type === 'guardrail'
          ? state.stats.guardrailsTriggered + 1
          : state.stats.guardrailsTriggered,
      },
    }));
  },

  clearEvents() {
    set({ events: [] });
  },

  setPaused(paused) {
    set({ paused });
  },

  // Active agents
  setActiveAgents(agents) {
    set((state) => ({
      activeAgents: agents,
      stats: {
        ...state.stats,
        activeAgents: agents.length,
      },
    }));
  },

  updateAgent(agentId, updates) {
    set((state) => ({
      activeAgents: state.activeAgents.map((a) =>
        a.id === agentId ? { ...a, ...updates } : a
      ),
    }));
  },

  // Stats
  updateStats(stats) {
    set((state) => ({
      stats: { ...state.stats, ...stats },
    }));
  },

  // Filters
  setFilter(key, value) {
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    }));
  },

  clearFilters() {
    set({
      filters: { eventType: null, agentId: null, timeRange: null },
    });
  },

  getFilteredEvents() {
    const { events, filters } = get();
    let filtered = [...events];

    if (filters.eventType) {
      filtered = filtered.filter((e) => e.type === filters.eventType);
    }

    if (filters.agentId) {
      filtered = filtered.filter((e) => e.agentId === filters.agentId);
    }

    if (filters.timeRange) {
      const cutoff = Date.now() - filters.timeRange;
      filtered = filtered.filter((e) => new Date(e.timestamp).getTime() > cutoff);
    }

    return filtered;
  },

  // Alerts
  addAlert(alert) {
    const id = alert.id || `alert-${Date.now()}`;
    const newAlert = {
      id,
      timestamp: new Date().toISOString(),
      severity: 'critical',
      autoDismiss: 10000,
      ...alert,
    };

    set((state) => ({
      alerts: [newAlert, ...state.alerts],
    }));

    // Auto-dismiss
    if (newAlert.autoDismiss > 0) {
      setTimeout(() => {
        get().dismissAlert(id);
      }, newAlert.autoDismiss);
    }

    return id;
  },

  dismissAlert(id) {
    set((state) => ({
      alerts: state.alerts.filter((a) => a.id !== id),
    }));
  },

  clearAlerts() {
    set({ alerts: [] });
  },
}));

export default useMonitoringStore;
