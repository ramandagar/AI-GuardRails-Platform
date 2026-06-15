const API_BASE = '/api/purpose-binding';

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

const purposeBindingService = {
  async getBindings() {
    const res = await request(API_BASE);
    return res.data;
  },

  async getBinding(agentId) {
    const res = await request(`${API_BASE}/${agentId}`);
    return res.data;
  },

  async setBinding(data) {
    const res = await request(API_BASE, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async updateBinding(agentId, data) {
    const res = await request(`${API_BASE}/${agentId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async checkCompliance(data) {
    const res = await request(`${API_BASE}/check`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async getViolations(agentId) {
    const res = await request(`${API_BASE}/${agentId}/violations`);
    return res.data;
  },

  async deleteBinding(agentId) {
    const res = await request(`${API_BASE}/${agentId}`, { method: 'DELETE' });
    return res.data;
  },
};

export default purposeBindingService;
