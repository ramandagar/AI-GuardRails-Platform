const API_BASE = '/api/indirect-injection';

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

const indirectInjectionService = {
  async scanContent(data) {
    const res = await request(`${API_BASE}/scan`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async getHistory(filters = {}) {
    const params = new URLSearchParams(filters).toString();
    const res = await request(`${API_BASE}/history${params ? '?' + params : ''}`);
    return res.data;
  },

  async quarantineContent(id) {
    const res = await request(`${API_BASE}/quarantine/${id}`, { method: 'POST' });
    return res.data;
  },

  async getStats() {
    const res = await request(`${API_BASE}/stats`);
    return res.data;
  },

  async classifyContent(data) {
    const res = await request(`${API_BASE}/classify`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },
};

export default indirectInjectionService;
