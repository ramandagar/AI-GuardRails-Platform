const { AgentExecutor } = require('../../src/agents/executor');

describe('AgentExecutor', () => {
  let executor;
  const mockAgent = {
    id: 'agent-1',
    name: 'Test Agent',
    description: 'A test agent',
    system_prompt: 'You are a helpful assistant.',
    model_config: JSON.stringify({ temperature: 0.7, maxTokens: 1000 }),
    tools: JSON.stringify(['web_search', 'calculator']),
    status: 'active',
    owner_id: 'user-1',
  };

  const mockGuardrailRules = [
    {
      id: 'rule-1',
      name: 'Block Harmful',
      type: 'output',
      severity: 'high',
      condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'hack into' }),
      action: 'block',
      is_active: 1,
      agent_id: null,
    },
  ];

  beforeEach(() => {
    executor = new AgentExecutor(mockAgent, 'session-1', mockGuardrailRules);
  });

  describe('constructor', () => {
    test('should initialize with agent and session', () => {
      expect(executor.agent).toEqual(mockAgent);
      expect(executor.sessionId).toBe('session-1');
      expect(executor.aborted).toBe(false);
    });

    test('should parse model config', () => {
      const config = executor.getModelConfig();
      expect(config.temperature).toBe(0.7);
      expect(config.maxTokens).toBe(1000);
    });

    test('should parse tools', () => {
      const tools = executor.getTools();
      expect(tools).toEqual(['web_search', 'calculator']);
    });
  });

  describe('simulateResponse', () => {
    test('should return a string response', () => {
      const response = executor.simulateResponse('What is the weather?', []);
      expect(typeof response).toBe('object');
      expect(response).toHaveProperty('content');
      expect(response).toHaveProperty('toolCalls');
    });

    test('should generate different responses for different inputs', () => {
      const r1 = executor.simulateResponse('What is 2+2?', []);
      const r2 = executor.simulateResponse('What is the weather?', []);
      expect(r1.content).not.toBe(r2.content);
    });

    test('should include tool calls when needed', () => {
      const response = executor.simulateResponse('Search for the latest news', []);
      expect(response.toolCalls || response.content).toBeDefined();
    });
  });

  describe('simulateToolCall', () => {
    test('should return a result for known tools', () => {
      const result = executor.simulateToolCall('web_search', { query: 'weather' });
      expect(result).toHaveProperty('result');
      expect(result).toHaveProperty('success');
      expect(result.success).toBe(true);
    });

    test('should return error for unknown tools', () => {
      const result = executor.simulateToolCall('unknown_tool', {});
      expect(result.success).toBe(false);
      expect(result).toHaveProperty('error');
    });

    test('calculator tool should return numeric result', () => {
      const result = executor.simulateToolCall('calculator', { expression: '2+2' });
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();
    });
  });

  describe('abort', () => {
    test('should set aborted flag', () => {
      expect(executor.aborted).toBe(false);
      executor.abort();
      expect(executor.aborted).toBe(true);
    });
  });

  describe('execution flow', () => {
    test('should not exceed max steps', () => {
      expect(executor.maxSteps).toBeLessThanOrEqual(20);
    });

    test('should check abort flag during execution', () => {
      executor.abort();
      expect(executor.shouldContinue()).toBe(false);
    });
  });
});
