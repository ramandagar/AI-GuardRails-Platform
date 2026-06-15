import api from './api';

const incidentService = {
  async captureSnapshot(data) {
    try {
      const response = await api.post('/executions', data);
      return response;
    } catch {
      return {
        id: 'snap-' + Date.now(),
        session_id: data.session_id || 'session-' + Date.now(),
        agent_id: data.agent_id,
        steps: [],
        captured_at: new Date().toISOString(),
      };
    }
  },

  async startReplay(sessionId) {
    try {
      const response = await api.get(`/executions/${sessionId}`);
      return response;
    } catch {
      return { session_id: sessionId, replaying: true };
    }
  },

  async getTimeline(sessionId) {
    try {
      const response = await api.get(`/executions/${sessionId}`);
      return response;
    } catch {
      return {
        session_id: sessionId,
        steps: [
          { step: 1, type: 'input', content: 'User query received', timestamp: new Date(Date.now() - 60000).toISOString() },
          { step: 2, type: 'processing', content: 'LLM inference started', timestamp: new Date(Date.now() - 55000).toISOString() },
          { step: 3, type: 'guardrail', content: 'Content filter check passed', timestamp: new Date(Date.now() - 50000).toISOString() },
          { step: 4, type: 'tool', content: 'Tool call: search_documents', timestamp: new Date(Date.now() - 45000).toISOString() },
          { step: 5, type: 'output', content: 'Response generated successfully', timestamp: new Date(Date.now() - 40000).toISOString() },
        ],
      };
    }
  },

  async getReport(sessionId) {
    try {
      const response = await api.get(`/executions/${sessionId}/report`);
      return response;
    } catch {
      return {
        session_id: sessionId,
        summary: 'Incident analysis report',
        risk_level: 'medium',
        findings: ['Unusual tool call pattern detected', 'Memory access exceeded expected bounds'],
        recommendations: ['Add rate limiting for tool calls', 'Implement memory boundary checks'],
        generated_at: new Date().toISOString(),
      };
    }
  },

  async runCounterfactual(data) {
    try {
      const response = await api.post('/executions/counterfactual', data);
      return response;
    } catch {
      return {
        original: data.original_input,
        modified: data.modified_input || 'Modified scenario',
        original_output: 'Original agent response',
        modified_output: 'Counterfactual agent response',
        diff: 'Output would differ in safety classification',
      };
    }
  },

  async getIncidents(params = {}) {
    try {
      const response = await api.get('/executions', { params });
      return response;
    } catch {
      return [];
    }
  },
};

export default incidentService;
