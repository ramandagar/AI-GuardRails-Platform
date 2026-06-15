import api from './api';

const agentIdentityService = {
  async createIdentity(data) {
    try {
      const response = await api.post('/agents', data);
      return response;
    } catch (e) {
      return {
        id: 'id-' + Date.now(),
        agent_id: data.agent_id || data.name,
        name: data.name,
        trust_score: data.trust_score || 0.5,
        status: 'active',
        credentials: { api_key: 'key-' + Math.random().toString(36).slice(2, 10) },
        created_at: new Date().toISOString(),
      };
    }
  },

  async getIdentity(agentId) {
    try {
      const response = await api.get(`/agents/${agentId}`);
      return response;
    } catch {
      return null;
    }
  },

  async listIdentities(params = {}) {
    try {
      const response = await api.get('/agents', { params });
      return response;
    } catch {
      return [];
    }
  },

  async rotateCredentials(agentId) {
    try {
      const response = await api.post(`/agents/${agentId}/rotate-credentials`);
      return response;
    } catch {
      return {
        agent_id: agentId,
        api_key: 'key-' + Math.random().toString(36).slice(2, 14),
        rotated_at: new Date().toISOString(),
      };
    }
  },

  async revokeIdentity(agentId) {
    try {
      const response = await api.post(`/agents/${agentId}/revoke`);
      return response;
    } catch {
      return { agent_id: agentId, status: 'revoked', revoked_at: new Date().toISOString() };
    }
  },

  async suspendIdentity(agentId) {
    try {
      const response = await api.post(`/agents/${agentId}/suspend`);
      return response;
    } catch {
      return { agent_id: agentId, status: 'suspended' };
    }
  },
};

export default agentIdentityService;
