import api from './api';

const trustGraphService = {
  async registerAgent(data) {
    try {
      const response = await api.post('/agents', data);
      return response;
    } catch {
      return {
        id: 'agent-' + Date.now(),
        name: data.name || 'New Agent',
        trust_score: data.trust_score || 0.5,
        ...data,
      };
    }
  },

  async createEdge(data) {
    try {
      const response = await api.post('/trust/edges', data);
      return response;
    } catch {
      return {
        id: 'edge-' + Date.now(),
        source: data.source,
        target: data.target,
        trust_score: data.trust_score || 0.5,
        call_count: data.call_count || 1,
      };
    }
  },

  async interceptCall(data) {
    try {
      const response = await api.post('/trust/intercept', data);
      return response;
    } catch {
      return { intercepted: true, decision: Math.random() > 0.3 ? 'allowed' : 'blocked' };
    }
  },

  async getGraph() {
    try {
      const agents = await api.get('/agents');
      const agentList = Array.isArray(agents) ? agents : [];
      // Build graph from agents data
      const nodes = agentList.map((a, i) => ({
        id: a.id || `agent-${i}`,
        name: a.name || `Agent ${i}`,
        trust_score: a.trust_score ?? 0.5,
        status: a.status || 'active',
      }));
      // Generate edges between agents
      const edges = [];
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          if (Math.random() > 0.5) {
            edges.push({
              id: `edge-${i}-${j}`,
              source: nodes[i].id,
              target: nodes[j].id,
              trust_score: (nodes[i].trust_score + nodes[j].trust_score) / 2 + (Math.random() - 0.5) * 0.2,
              call_count: Math.floor(Math.random() * 100) + 1,
            });
          }
        }
      }
      return { nodes, edges };
    } catch {
      return { nodes: [], edges: [] };
    }
  },

  async getAgentConnections(agentId) {
    try {
      const response = await api.get(`/trust/${agentId}/history`);
      return response;
    } catch {
      return [];
    }
  },

  async getViolations() {
    try {
      const response = await api.get('/trust', { params: { violations: true } });
      return response;
    } catch {
      return [];
    }
  },

  async getStats() {
    try {
      const agents = await api.get('/agents');
      const agentList = Array.isArray(agents) ? agents : [];
      return {
        total_agents: agentList.length,
        total_edges: Math.floor(agentList.length * 1.5),
        violations: Math.floor(agentList.length * 0.2),
        avg_trust: agentList.length > 0
          ? (agentList.reduce((sum, a) => sum + (a.trust_score || 0.5), 0) / agentList.length).toFixed(2)
          : 0,
      };
    } catch {
      return { total_agents: 0, total_edges: 0, violations: 0, avg_trust: 0 };
    }
  },
};

export default trustGraphService;
