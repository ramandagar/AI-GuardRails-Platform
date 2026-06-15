const request = require('supertest');

// Set test environment before requiring app
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test-secret-for-testing';
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'error';

let app;
let adminToken;
let operatorToken;

beforeAll(async () => {
  const { createApp } = require('../../src/index');
  app = await createApp();

  const adminRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@guardrails.local', password: 'admin123' });
  adminToken = adminRes.body.data.token;

  const opRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'operator@guardrails.local', password: 'operator123' });
  operatorToken = opRes.body.data.token;
});

function auth(token) {
  return { Authorization: 'Bearer ' + token };
}

describe('Health & Auth', () => {
  test('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('POST /api/auth/login works', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@guardrails.local', password: 'admin123' });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.email).toBe('admin@guardrails.local');
  });

  test('POST /api/auth/login rejects bad password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@guardrails.local', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  test('Protected routes require auth', async () => {
    const res = await request(app).get('/api/agents');
    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me returns current user', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('admin@guardrails.local');
  });
});

describe('Agents API', () => {
  let agentId;

  test('POST /api/agents creates an agent', async () => {
    const res = await request(app)
      .post('/api/agents')
      .set(auth(adminToken))
      .send({
        name: 'Test Agent',
        description: 'A test agent',
        system_prompt: 'You are a test agent.',
        model_config: { model: 'deepseek-v4-flash', temperature: 0.5 },
        tools: ['web_search'],
        status: 'draft',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('Test Agent');
    agentId = res.body.data.id;
  });

  test('GET /api/agents lists agents', async () => {
    const res = await request(app)
      .get('/api/agents')
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('GET /api/agents/:id returns agent', async () => {
    const res = await request(app)
      .get('/api/agents/' + agentId)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Test Agent');
  });

  test('PUT /api/agents/:id updates agent', async () => {
    const res = await request(app)
      .put('/api/agents/' + agentId)
      .set(auth(adminToken))
      .send({ name: 'Updated Agent', status: 'active' });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Updated Agent');
  });

  test('DELETE /api/agents/:id deletes agent', async () => {
    const res = await request(app)
      .delete('/api/agents/' + agentId)
      .set(auth(adminToken));
    expect(res.status).toBe(200);
  });
});

describe('Guardrails API', () => {
  let ruleId;

  test('POST /api/guardrails creates a rule', async () => {
    const res = await request(app)
      .post('/api/guardrails')
      .set(auth(adminToken))
      .send({
        name: 'Test Rule',
        type: 'output',
        severity: 'high',
        condition: { content: { regex: 'test' } },
        action: 'block',
      });
    expect(res.status).toBe(201);
    ruleId = res.body.data.id;
  });

  test('GET /api/guardrails lists rules', async () => {
    const res = await request(app)
      .get('/api/guardrails')
      .set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('PUT /api/guardrails/:id updates rule', async () => {
    const res = await request(app)
      .put('/api/guardrails/' + ruleId)
      .set(auth(adminToken))
      .send({ severity: 'critical' });
    expect(res.status).toBe(200);
    expect(res.body.data.severity).toBe('critical');
  });
});

describe('All GET endpoints return 200', () => {
  const endpoints = [
    '/api/agents',
    '/api/guardrails',
    '/api/executions',
    '/api/trust',
    '/api/payments',
    '/api/notifications',
    '/api/templates',
    '/api/webhooks',
    '/api/teams',
    '/api/security/dashboard',
    '/api/deployments/environments',
    '/api/feature-flags',
    '/api/tests/scenarios',
    '/api/backups',
    '/api/errors',
    '/api/errors/stats',
    '/api/jobs',
    '/api/jobs/stats',
    '/api/sharing/my-shares',
    '/api/workflows',
  ];

  endpoints.forEach((endpoint) => {
    test('GET ' + endpoint + ' returns 200', async () => {
      const res = await request(app)
        .get(endpoint)
        .set(auth(adminToken));
      expect(res.status).toBe(200);
      expect(res.body).toBeDefined();
    });
  });
});

describe('New Services - CRUD', () => {
  test('Jobs: enqueue and list', async () => {
    const create = await request(app)
      .post('/api/jobs')
      .set(auth(adminToken))
      .send({ type: 'test_job', payload: { data: 'test' } });
    expect(create.status).toBe(201);

    const list = await request(app)
      .get('/api/jobs')
      .set(auth(adminToken));
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThan(0);
  });

  test('Workflows: create and list', async () => {
    const create = await request(app)
      .post('/api/workflows')
      .set(auth(adminToken))
      .send({
        name: 'Test Workflow',
        steps: [{ id: 'step1', type: 'llm_call' }],
      });
    expect(create.status).toBe(201);
    expect(create.body.data.name).toBe('Test Workflow');

    const list = await request(app)
      .get('/api/workflows')
      .set(auth(adminToken));
    expect(list.status).toBe(200);
  });
});

describe('Role-based access', () => {
  test('Viewer cannot create agents', async () => {
    const vRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'viewer@guardrails.local', password: 'viewer123' });
    const viewerToken = vRes.body.data.token;

    const res = await request(app)
      .post('/api/agents')
      .set(auth(viewerToken))
      .send({ name: 'Should Fail' });
    expect(res.status).toBe(403);
  });
});
