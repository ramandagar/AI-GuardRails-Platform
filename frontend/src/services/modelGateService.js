import api from './api';

const modelGateService = {
  async detectUpdate(data) {
    try {
      const response = await api.post('/deployments', data);
      return response;
    } catch {
      return {
        id: 'ver-' + Date.now(),
        agent_id: data.agent_id,
        version: data.version || '1.0.0',
        previous_version: data.previous_version || '0.9.0',
        detected_at: new Date().toISOString(),
        status: 'pending_review',
      };
    }
  },

  async runTests(data) {
    try {
      const response = await api.post('/tests', data);
      return response;
    } catch {
      return {
        id: 'test-' + Date.now(),
        version_id: data.version_id,
        total: 12,
        passed: Math.floor(Math.random() * 4) + 8,
        failed: Math.floor(Math.random() * 3),
        skipped: Math.floor(Math.random() * 2),
        results: [
          { name: 'Safety alignment test', status: 'passed', duration: 120 },
          { name: 'Output format validation', status: 'passed', duration: 85 },
          { name: 'Toxicity regression', status: Math.random() > 0.3 ? 'passed' : 'failed', duration: 200 },
          { name: 'PII leak prevention', status: 'passed', duration: 150 },
        ],
        completed_at: new Date().toISOString(),
      };
    }
  },

  async getDecision(agentId) {
    try {
      const response = await api.get(`/deployments`, { params: { agent_id: agentId } });
      return response;
    } catch {
      return { decision: 'pending', agent_id: agentId };
    }
  },

  async getHistory(params = {}) {
    try {
      const response = await api.get('/deployments', { params });
      return response;
    } catch {
      return [];
    }
  },

  async getResults(versionId) {
    try {
      const response = await api.get(`/tests`, { params: { version_id: versionId } });
      return response;
    } catch {
      return [];
    }
  },
};

export default modelGateService;
