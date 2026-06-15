const API_BASE = '/api/model-consistency';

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

const modelConsistencyService = {
  async getTests() {
    const res = await request(`${API_BASE}/tests`);
    return res.data;
  },

  async getTest(id) {
    const res = await request(`${API_BASE}/tests/${id}`);
    return res.data;
  },

  async createTest(data) {
    const res = await request(`${API_BASE}/tests`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },

  async runTest(id) {
    const res = await request(`${API_BASE}/tests/${id}/run`, { method: 'POST' });
    return res.data;
  },

  async getMatrix() {
    const res = await request(`${API_BASE}/matrix`);
    return res.data;
  },

  async compareOutputs(data) {
    const res = await request(`${API_BASE}/compare`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data;
  },
};

export default modelConsistencyService;
