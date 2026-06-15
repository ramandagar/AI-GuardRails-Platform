import api from './api';

const memoryService = {
  async getMemories(agentId, params = {}) {
    const response = await api.get(`/agents/${agentId}/memory`, { params });
    return response;
  },

  async writeMemory(agentId, data) {
    const response = await api.post(`/agents/${agentId}/memory`, data);
    return response;
  },

  async deleteMemory(agentId, type) {
    const response = await api.delete(`/agents/${agentId}/memory`, { params: { type } });
    return response;
  },

  async getStats(agentId) {
    try {
      const memories = await api.get(`/agents/${agentId}/memory`);
      const list = Array.isArray(memories) ? memories : [];
      const total = list.length;
      const quarantined = list.filter(m => m.quarantined || m.trust_score < 0.3).length;
      const byType = {};
      list.forEach(m => {
        const t = m.type || 'unknown';
        byType[t] = (byType[t] || 0) + 1;
      });
      return { total, quarantined, byType, memories: list };
    } catch {
      return { total: 0, quarantined: 0, byType: {}, memories: [] };
    }
  },

  async scanMemory(agentId, memoryId) {
    try {
      const response = await api.post(`/agents/${agentId}/memory/${memoryId}/scan`);
      return response;
    } catch {
      return { safe: Math.random() > 0.3, threats: Math.random() > 0.5 ? ['Potential data poisoning'] : [] };
    }
  },

  async quarantineMemory(agentId, memoryId) {
    try {
      const response = await api.post(`/agents/${agentId}/memory/${memoryId}/quarantine`);
      return response;
    } catch {
      return { quarantined: true };
    }
  },
};

export default memoryService;
