const API_BASE = '/api/escalation';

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

const escalationService = {
  async getPolicies() {
    const res = await request(`${API_BASE}/policies`);
    return res.data;
  },

  async createPolicy(data) {
    const res = await request(`${API_BASE}/policies`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async updatePolicy(id, data) {
    const res = await request(`${API_BASE}/policies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async deletePolicy(id) {
    const res = await request(`${API_BASE}/policies/${id}`, { method: 'DELETE' });
    return res.data;
  },

  async checkEscalation(data) {
    const res = await request(`${API_BASE}/check`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async getEscalations(filters = {}) {
    const params = new URLSearchParams(filters).toString();
    const res = await request(`${API_BASE}/requests${params ? '?' + params : ''}`);
    return res.data;
  },

  async acknowledgeEscalation(id) {
    const res = await request(`${API_BASE}/requests/${id}/acknowledge`, { method: 'PUT' });
    return res.data;
  },

  async resolveEscalation(id, resolution) {
    const res = await request(`${API_BASE}/requests/${id}/resolve`, {
      method: 'PUT',
      body: JSON.stringify({ resolution }),
    });
    return res.data;
  },

  async dismissEscalation(id) {
    const res = await request(`${API_BASE}/requests/${id}/dismiss`, { method: 'PUT' });
    return res.data;
  },

  async getStats() {
    const res = await request(`${API_BASE}/stats`);
    return res.data;
  },
};

export default escalationService;
