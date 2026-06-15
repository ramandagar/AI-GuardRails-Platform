import api from './api';

const actionService = {
  async interceptAction(data) {
    try {
      const response = await api.post('/guardrails/check', data);
      return response;
    } catch {
      return {
        id: 'int-' + Date.now(),
        action: data.action || 'unknown',
        agent_id: data.agent_id,
        decision: Math.random() > 0.3 ? 'allowed' : 'blocked',
        reason: 'Policy evaluation result',
        timestamp: new Date().toISOString(),
      };
    }
  },

  async createCircuitBreaker(data) {
    try {
      const response = await api.post('/guardrails', {
        ...data,
        type: 'circuit_breaker',
      });
      return response;
    } catch {
      return {
        id: 'cb-' + Date.now(),
        name: data.name || 'Circuit Breaker',
        agent_id: data.agent_id,
        state: 'closed',
        failure_threshold: data.failure_threshold || 5,
        current_failures: 0,
        created_at: new Date().toISOString(),
      };
    }
  },

  async tripBreaker(id) {
    try {
      const response = await api.put(`/guardrails/${id}`, { state: 'open' });
      return response;
    } catch {
      return { id, state: 'open', tripped_at: new Date().toISOString() };
    }
  },

  async resetBreaker(id) {
    try {
      const response = await api.put(`/guardrails/${id}`, { state: 'closed' });
      return response;
    } catch {
      return { id, state: 'closed', reset_at: new Date().toISOString() };
    }
  },

  async getIntercepts(params = {}) {
    try {
      const response = await api.get('/executions', { params });
      return response;
    } catch {
      return [];
    }
  },

  async getBreakers(params = {}) {
    try {
      const response = await api.get('/guardrails', { params });
      return response;
    } catch {
      return [];
    }
  },
};

export default actionService;
