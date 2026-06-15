const API_BASE = '/api/cascade';

async function request(url, options = {}) {
  const token = localStorage.getItem('token');
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

const cascadeService = {
  async getRules() {
    const res = await request(`${API_BASE}/rules`);
    return res.data;
  },

  async createRule(data) {
    const res = await request(`${API_BASE}/rules`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async checkRisk(data) {
    const res = await request(`${API_BASE}/check`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async recordInteraction(data) {
    const res = await request(`${API_BASE}/intercept`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async getEvents(filters = {}) {
    const params = new URLSearchParams(filters).toString();
    const res = await request(`${API_BASE}/events${params ? '?' + params : ''}`);
    return res.data;
  },

  async tripBreaker(ruleId) {
    const res = await request(`${API_BASE}/rules/${ruleId}/trip`, { method: 'POST' });
    return res.data;
  },

  async resetBreaker(ruleId) {
    const res = await request(`${API_BASE}/rules/${ruleId}/reset`, { method: 'POST' });
    return res.data;
  },

  async deleteRule(ruleId) {
    const res = await request(`${API_BASE}/rules/${ruleId}`, { method: 'DELETE' });
    return res.data;
  },
};

export default cascadeService;
