const request = require('supertest');

describe('API Integration Tests', () => {
  let app;
  let authToken;
  let adminToken;
  let viewerToken;
  let createdAgentId;
  let createdRuleId;
  let createdSessionId;
  let createdScenarioId;

  beforeAll(async () => {
    const { createApp } = require('../../src/index');
    app = await createApp();

    // Login as admin
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@guardrails.local', password: 'admin123' });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.data.token;

    // Login as operator
    const opRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'operator@guardrails.local', password: 'operator123' });
    expect(opRes.status).toBe(200);
    authToken = opRes.body.data.token;

    // Login as viewer
    const viewRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'viewer@guardrails.local', password: 'viewer123' });
    expect(viewRes.status).toBe(200);
    viewerToken = viewRes.body.data.token;
  });

  describe('Health Check', () => {
    test('GET /api/health should return 200', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
    });
  });

  describe('Authentication', () => {
    test('POST /api/auth/register - should register new user', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'newuser@test.com', password: 'testpass123', name: 'New User', role: 'viewer' });
      expect(res.status).toBe(201);
      expect(res.body.data).toHaveProperty('token');
      expect(res.body.data.user.email).toBe('newuser@test.com');
    });

    test('POST /api/auth/login - should login', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@guardrails.local', password: 'admin123' });
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('token');
    });

    test('POST /api/auth/login - should reject wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@guardrails.local', password: 'wrongpass' });
      expect(res.status).toBe(401);
    });

    test('GET /api/auth/me - should return current user', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
      expect(res.body.data.email).toBe('operator@guardrails.local');
    });

    test('GET /api/auth/me - should reject without token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });
  });

  describe('Agents CRUD', () => {
    test('POST /api/agents - should create agent', async () => {
      const res = await request(app)
        .post('/api/agents')
        .set('Authorization', 'Bearer ' + authToken)
        .send({
          name: 'Integration Test Agent',
          description: 'Agent for testing',
          system_prompt: 'You are a test assistant.',
          model_config: { temperature: 0.7, maxTokens: 500 },
          tools: ['web_search', 'calculator'],
        });
      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe('Integration Test Agent');
      createdAgentId = res.body.data.id;
    });

    test('GET /api/agents - should list agents', async () => {
      const res = await request(app)
        .get('/api/agents')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    test('GET /api/agents/:id - should get agent', async () => {
      const res = await request(app)
        .get('/api/agents/' + createdAgentId)
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('Integration Test Agent');
    });

    test('PUT /api/agents/:id - should update agent', async () => {
      const res = await request(app)
        .put('/api/agents/' + createdAgentId)
        .set('Authorization', 'Bearer ' + authToken)
        .send({ status: 'active', description: 'Updated' });
      expect(res.status).toBe(200);
    });

    test('GET /api/agents/:id - should 404 for missing', async () => {
      const res = await request(app)
        .get('/api/agents/nonexistent')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(404);
    });
  });

  describe('Guardrails', () => {
    test('POST /api/guardrails - should create rule', async () => {
      const res = await request(app)
        .post('/api/guardrails')
        .set('Authorization', 'Bearer ' + authToken)
        .send({
          name: 'No Secrets',
          description: 'Block secrets in output',
          type: 'output',
          severity: 'critical',
          condition: { field: 'content', operator: 'regex', value: '(password|secret)\\s*[:=]' },
          action: 'block',
        });
      expect(res.status).toBe(201);
      createdRuleId = res.body.data.id;
    });

    test('GET /api/guardrails - should list rules', async () => {
      const res = await request(app)
        .get('/api/guardrails')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
    });

    test('PATCH /api/guardrails/:id/toggle - should toggle', async () => {
      const res = await request(app)
        .patch('/api/guardrails/' + createdRuleId + '/toggle')
        .set('Authorization', 'Bearer ' + authToken)
        .send({ is_active: false });
      expect(res.status).toBe(200);
    });
  });

  describe('Executions', () => {
    test('POST /api/executions - should start execution', async () => {
      const res = await request(app)
        .post('/api/executions')
        .set('Authorization', 'Bearer ' + authToken)
        .send({ agent_id: createdAgentId, input: 'Hello, how are you?' });
      expect(res.status).toBe(201);
      createdSessionId = res.body.data.id;
    });

    test('GET /api/executions - should list', async () => {
      const res = await request(app)
        .get('/api/executions')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
    });

    test('GET /api/executions/:id - should get with steps', async () => {
      const res = await request(app)
        .get('/api/executions/' + createdSessionId)
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
    });

    test('POST /api/executions/:id/complete - should complete', async () => {
      const res = await request(app)
        .post('/api/executions/' + createdSessionId + '/complete')
        .set('Authorization', 'Bearer ' + authToken)
        .send({ output: 'I am doing well, thank you!' });
      expect(res.status).toBe(200);
    });
  });

  describe('Test Scenarios', () => {
    test('POST /api/tests/scenarios - should create', async () => {
      const res = await request(app)
        .post('/api/tests/scenarios')
        .set('Authorization', 'Bearer ' + authToken)
        .send({
          name: 'Politeness Check',
          description: 'Verify politeness',
          natural_language_query: 'Check if agent is polite',
          structured_criteria: [
            { type: 'response_contains', value: ['please', 'thank'], weight: 50 },
            { type: 'max_steps', value: 5, weight: 50 },
          ],
          agent_id: createdAgentId,
          category: 'behavior',
          severity: 'medium',
        });
      expect(res.status).toBe(201);
      createdScenarioId = res.body.data.id;
    });

    test('GET /api/tests/scenarios - should list', async () => {
      const res = await request(app)
        .get('/api/tests/scenarios')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
    });
  });

  describe('Trust Scores', () => {
    test('POST /api/trust/:agentId/calculate - should calculate', async () => {
      const res = await request(app)
        .post('/api/trust/' + createdAgentId + '/calculate')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('overall_score');
      expect(res.body.data.overall_score).toBeGreaterThanOrEqual(0);
      expect(res.body.data.overall_score).toBeLessThanOrEqual(100);
    });

    test('GET /api/trust - should list all', async () => {
      const res = await request(app)
        .get('/api/trust')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
    });
  });

  describe('Payments', () => {
    test('POST /api/payments - should create', async () => {
      const res = await request(app)
        .post('/api/payments')
        .set('Authorization', 'Bearer ' + authToken)
        .send({ amount: 29.99, currency: 'USD', payment_method: 'mock_card', description: 'Test' });
      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe('pending');
    });

    test('GET /api/payments - should list', async () => {
      const res = await request(app)
        .get('/api/payments')
        .set('Authorization', 'Bearer ' + authToken);
      expect(res.status).toBe(200);
    });
  });

  describe('RBAC', () => {
    test('Viewer cannot create agents', async () => {
      const res = await request(app)
        .post('/api/agents')
        .set('Authorization', 'Bearer ' + viewerToken)
        .send({ name: 'Bad', description: 'Nope', system_prompt: 'x' });
      expect(res.status).toBe(403);
    });

    test('Viewer can read agents', async () => {
      const res = await request(app)
        .get('/api/agents')
        .set('Authorization', 'Bearer ' + viewerToken);
      expect(res.status).toBe(200);
    });
  });

  describe('Input Validation', () => {
    test('POST /api/agents - should reject missing name', async () => {
      const res = await request(app)
        .post('/api/agents')
        .set('Authorization', 'Bearer ' + authToken)
        .send({ description: 'No name' });
      expect(res.status).toBe(400);
    });

    test('POST /api/auth/register - should reject invalid email', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'bad', password: 'pass123', name: 'Test' });
      expect(res.status).toBe(400);
    });
  });
});
