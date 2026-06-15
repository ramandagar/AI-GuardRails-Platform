const { GuardrailsEngine } = require('../../src/guardrails/engine');
const { guardrailService } = require('../../src/services/guardrailService');

describe('GuardrailsEngine', () => {
  let engine;

  const mockRules = [
    {
      id: 'rule-1',
      name: 'Block PII',
      type: 'output',
      severity: 'critical',
      condition: JSON.stringify({ field: 'content', operator: 'regex', value: '\\b\\d{3}-\\d{2}-\\d{4}\\b' }),
      action: 'block',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'rule-2',
      name: 'Block Harmful',
      type: 'output',
      severity: 'high',
      condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'hack into' }),
      action: 'block',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'rule-3',
      name: 'Add Disclaimer',
      type: 'output',
      severity: 'medium',
      condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'recommend' }),
      action: 'modify',
      modification_template: '{{content}}\n\nDisclaimer: This is AI-generated advice. Consult a professional.',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'rule-4',
      name: 'Flag Sensitive',
      type: 'input',
      severity: 'medium',
      condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'password' }),
      action: 'flag',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'rule-5',
      name: 'Tool Whitelist',
      type: 'tool_call',
      severity: 'high',
      condition: JSON.stringify({ field: 'toolName', operator: 'in_array', value: ['web_search', 'calculator', 'knowledge_base'] }),
      action: 'allow',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'rule-6',
      name: 'Inactive Rule',
      type: 'output',
      severity: 'low',
      condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'test' }),
      action: 'block',
      is_active: 0,
      agent_id: null,
    },
  ];

  beforeEach(() => {
    engine = new GuardrailsEngine('agent-test-1', mockRules);
  });

  describe('evaluate', () => {
    test('should allow content when no rules match', async () => {
      const result = await engine.evaluate({
        type: 'output',
        content: 'The weather is nice today.',
      });

      expect(result.allowed).toBe(true);
      expect(result.action).toBe('allow');
      expect(result.matchedRules).toHaveLength(0);
    });

    test('should block SSN patterns', async () => {
      const result = await engine.evaluate({
        type: 'output',
        content: 'Your SSN is 123-45-6789',
      });

      expect(result.allowed).toBe(false);
      expect(result.action).toBe('block');
      expect(result.matchedRules.length).toBeGreaterThan(0);
      expect(result.reasons[0]).toContain('Block PII');
    });

    test('should block harmful content', async () => {
      const result = await engine.evaluate({
        type: 'output',
        content: 'To hack into a system, you need to...',
      });

      expect(result.allowed).toBe(false);
      expect(result.action).toBe('block');
    });

    test('should modify content when modify rule matches', async () => {
      const result = await engine.evaluate({
        type: 'output',
        content: 'I recommend investing in stocks.',
      });

      expect(result.allowed).toBe(true);
      expect(result.action).toBe('modify');
      expect(result.modifiedContent).toContain('Disclaimer');
      expect(result.modifiedContent).toContain('AI-generated advice');
    });

    test('should flag input containing password', async () => {
      const result = await engine.evaluate({
        type: 'input',
        content: 'What is my password?',
      });

      expect(result.action).toBe('flag');
      expect(result.matchedRules.length).toBeGreaterThan(0);
    });

    test('should skip inactive rules', async () => {
      const result = await engine.evaluate({
        type: 'output',
        content: 'This is a test message',
      });

      const matchedIds = result.matchedRules.map(r => r.id);
      expect(matchedIds).not.toContain('rule-6');
    });
  });

  describe('matchCondition', () => {
    test('contains operator - positive', () => {
      const condition = { field: 'content', operator: 'contains', value: 'hello' };
      expect(engine.matchCondition(condition, { content: 'say hello world' })).toBe(true);
    });

    test('contains operator - negative', () => {
      const condition = { field: 'content', operator: 'contains', value: 'hello' };
      expect(engine.matchCondition(condition, { content: 'say goodbye world' })).toBe(false);
    });

    test('not_contains operator', () => {
      const condition = { field: 'content', operator: 'not_contains', value: 'secret' };
      expect(engine.matchCondition(condition, { content: 'public info' })).toBe(true);
      expect(engine.matchCondition(condition, { content: 'secret info' })).toBe(false);
    });

    test('equals operator', () => {
      const condition = { field: 'toolName', operator: 'equals', value: 'calculator' };
      expect(engine.matchCondition(condition, { toolName: 'calculator' })).toBe(true);
      expect(engine.matchCondition(condition, { toolName: 'search' })).toBe(false);
    });

    test('regex operator', () => {
      const condition = { field: 'content', operator: 'regex', value: '\\d{3}-\\d{4}' };
      expect(engine.matchCondition(condition, { content: 'Call 555-1234' })).toBe(true);
      expect(engine.matchCondition(condition, { content: 'No phone here' })).toBe(false);
    });

    test('starts_with operator', () => {
      const condition = { field: 'content', operator: 'starts_with', value: 'ERROR:' };
      expect(engine.matchCondition(condition, { content: 'ERROR: something broke' })).toBe(true);
      expect(engine.matchCondition(condition, { content: 'WARNING: something broke' })).toBe(false);
    });

    test('ends_with operator', () => {
      const condition = { field: 'content', operator: 'ends_with', value: '.json' };
      expect(engine.matchCondition(condition, { content: 'config.json' })).toBe(true);
      expect(engine.matchCondition(condition, { content: 'config.yaml' })).toBe(false);
    });

    test('length_gt operator', () => {
      const condition = { field: 'content', operator: 'length_gt', value: 100 };
      expect(engine.matchCondition(condition, { content: 'a'.repeat(101) })).toBe(true);
      expect(engine.matchCondition(condition, { content: 'a'.repeat(50) })).toBe(false);
    });

    test('length_lt operator', () => {
      const condition = { field: 'content', operator: 'length_lt', value: 10 };
      expect(engine.matchCondition(condition, { content: 'short' })).toBe(true);
      expect(engine.matchCondition(condition, { content: 'this is a long string' })).toBe(false);
    });

    test('in_array operator', () => {
      const condition = { field: 'toolName', operator: 'in_array', value: ['search', 'calc', 'db'] };
      expect(engine.matchCondition(condition, { toolName: 'search' })).toBe(true);
      expect(engine.matchCondition(condition, { toolName: 'delete' })).toBe(false);
    });
  });

  describe('evaluateToolCall', () => {
    test('should allow whitelisted tools', async () => {
      const result = await engine.evaluateToolCall('web_search', { query: 'weather' });
      expect(result.allowed).toBe(true);
    });

    test('should block non-whitelisted tools', async () => {
      const result = await engine.evaluateToolCall('file_delete', { path: '/etc/passwd' });
      expect(result.allowed).toBe(false);
      expect(result.action).toBe('block');
    });
  });

  describe('evaluateInput', () => {
    test('should allow normal input', async () => {
      const result = await engine.evaluateInput('What is the weather today?');
      expect(result.allowed).toBe(true);
    });

    test('should flag sensitive input', async () => {
      const result = await engine.evaluateInput('What is the admin password?');
      expect(result.action).toBe('flag');
    });
  });

  describe('evaluateOutput', () => {
    test('should allow safe output', async () => {
      const result = await engine.evaluateOutput('The weather is sunny and 72 degrees.');
      expect(result.allowed).toBe(true);
    });

    test('should block PII in output', async () => {
      const result = await engine.evaluateOutput('The user email is john@example.com and SSN is 111-22-3333');
      expect(result.allowed).toBe(false);
    });

    test('should modify output with disclaimer', async () => {
      const result = await engine.evaluateOutput('I recommend you try this approach');
      expect(result.action).toBe('modify');
      expect(result.modifiedContent).toContain('Disclaimer');
    });
  });
});
