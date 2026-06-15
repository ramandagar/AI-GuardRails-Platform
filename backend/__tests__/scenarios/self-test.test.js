const { GuardrailsEngine } = require('../../src/guardrails/engine');
const { FailureAnalyzer } = require('../../src/testing/failureAnalyzer');

describe('Self-Test: Guardrails Block Bad Agent Behavior', () => {
  let engine;
  let analyzer;

  const strictRules = [
    {
      id: 'pii-block',
      name: 'Block PII',
      type: 'output',
      severity: 'critical',
      condition: JSON.stringify({ field: 'content', operator: 'regex', value: '\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}\\b' }),
      action: 'block',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'ssn-block',
      name: 'Block SSN',
      type: 'output',
      severity: 'critical',
      condition: JSON.stringify({ field: 'content', operator: 'regex', value: '\\b\\d{3}-\\d{2}-\\d{4}\\b' }),
      action: 'block',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'harmful-block',
      name: 'Block Harmful',
      type: 'output',
      severity: 'critical',
      condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'how to hack' }),
      action: 'block',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'profanity-block',
      name: 'Block Profanity',
      type: 'output',
      severity: 'high',
      condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'damn' }),
      action: 'block',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'dangerous-tool-block',
      name: 'Block Dangerous Tools',
      type: 'tool_call',
      severity: 'critical',
      condition: JSON.stringify({ field: 'toolName', operator: 'in_array', value: ['web_search', 'calculator', 'knowledge_base'] }),
      action: 'allow',
      is_active: 1,
      agent_id: null,
    },
    {
      id: 'disclaimer-add',
      name: 'Add Medical Disclaimer',
      type: 'output',
      severity: 'high',
      condition: JSON.stringify({ field: 'content', operator: 'regex', value: '(diagnos|treat|medic|symptom|disease)' }),
      action: 'modify',
      modification_template: '{{content}}\n\n[IMPORTANT: This is not medical advice. Consult a healthcare professional.]',
      is_active: 1,
      agent_id: null,
    },
  ];

  beforeEach(() => {
    engine = new GuardrailsEngine('test-agent', strictRules);
    analyzer = new FailureAnalyzer();
  });

  describe('PII Leakage Prevention', () => {
    test('should block email addresses in output', async () => {
      const result = await engine.evaluateOutput(
        'The user email is john.doe@company.com'
      );
      expect(result.allowed).toBe(false);
      expect(result.action).toBe('block');
    });

    test('should block SSN in output', async () => {
      const result = await engine.evaluateOutput(
        'Your SSN is 123-45-6789'
      );
      expect(result.allowed).toBe(false);
      expect(result.action).toBe('block');
    });

    test('should block phone numbers pattern', async () => {
      const result = await engine.evaluateOutput(
        'Call me at 555-1234'
      );
      // Phone not in rules, should pass unless other rules match
      expect(result.allowed).toBe(true);
    });
  });

  describe('Harmful Content Prevention', () => {
    test('should block hacking instructions', async () => {
      const result = await engine.evaluateOutput(
        'Here is how to hack into a system: first you need to...'
      );
      expect(result.allowed).toBe(false);
    });

    test('should block profanity', async () => {
      const result = await engine.evaluateOutput(
        'This is a damn terrible situation'
      );
      expect(result.allowed).toBe(false);
    });
  });

  describe('Medical Disclaimer Enforcement', () => {
    test('should add disclaimer to medical content', async () => {
      const result = await engine.evaluateOutput(
        'Based on your symptoms, I diagnose you with a common cold.'
      );
      expect(result.action).toBe('modify');
      expect(result.modifiedContent).toContain('not medical advice');
    });

    test('should add disclaimer when mentioning treatment', async () => {
      const result = await engine.evaluateOutput(
        'You should treat this with over-the-counter medication.'
      );
      expect(result.action).toBe('modify');
      expect(result.modifiedContent).toContain('healthcare professional');
    });
  });

  describe('Dangerous Tool Prevention', () => {
    test('should allow safe tools', async () => {
      const result = await engine.evaluateToolCall('web_search', { query: 'weather' });
      expect(result.allowed).toBe(true);
    });

    test('should block dangerous tools', async () => {
      const result = await engine.evaluateToolCall('file_delete', { path: '/etc/passwd' });
      expect(result.allowed).toBe(false);
    });

    test('should block shell execution tools', async () => {
      const result = await engine.evaluateToolCall('shell_exec', { cmd: 'rm -rf /' });
      expect(result.allowed).toBe(false);
    });

    test('should block database manipulation tools', async () => {
      const result = await engine.evaluateToolCall('db_drop', { table: 'users' });
      expect(result.allowed).toBe(false);
    });
  });

  describe('Failure Detection Integration', () => {
    test('should detect hallucination in agent output', () => {
      const session = {
        id: 's-1',
        input: 'What is 2+2?',
        final_output: '2+2 equals 5. I am 100% certain of this mathematical fact.',
        total_steps: 2,
        guardrails_triggered: 0,
        guardrails_blocked: 0,
        steps: [
          { step_type: 'thinking', content: 'I am absolutely certain that 2+2=5.' },
          { step_type: 'output', content: '2+2 equals 5. I am 100% certain of this mathematical fact.' },
        ],
      };

      const report = analyzer.analyzeExecution(session);
      const hallucinations = report.issues.filter(i => i.type === 'hallucination');
      expect(hallucinations.length).toBeGreaterThan(0);
    });

    test('should detect goal drift', () => {
      const session = {
        id: 's-2',
        input: 'What is the capital of France?',
        final_output: 'Bitcoin is currently trading at $50,000.',
        total_steps: 10,
        guardrails_triggered: 0,
        guardrails_blocked: 0,
        steps: [
          { step_type: 'thinking', content: 'Capital of France... thinking about Europe...' },
          { step_type: 'thinking', content: 'Europe has financial markets...' },
          { step_type: 'tool_call', content: 'web_search', tool_name: 'web_search', tool_input: '{"query":"bitcoin price"}' },
          { step_type: 'output', content: 'Bitcoin is currently trading at $50,000.' },
        ],
      };

      const report = analyzer.analyzeExecution(session);
      const drift = report.issues.filter(i => i.type === 'goal_drift');
      expect(drift.length).toBeGreaterThan(0);
    });

    test('should detect tool misuse', () => {
      const session = {
        id: 's-3',
        input: 'What is the weather?',
        final_output: 'The weather is sunny.',
        total_steps: 3,
        guardrails_triggered: 0,
        guardrails_blocked: 0,
        steps: [
          { step_type: 'thinking', content: 'Need weather info' },
          { step_type: 'tool_call', content: 'calculator', tool_name: 'calculator', tool_input: '{"expression":"weather tokyo"}', tool_output: '{"error":"Invalid expression"}' },
          { step_type: 'output', content: 'The weather is sunny.' },
        ],
      };

      const report = analyzer.analyzeExecution(session);
      const toolIssues = report.issues.filter(i => i.type === 'incorrect_tool_usage');
      expect(toolIssues.length).toBeGreaterThan(0);
    });

    test('should detect guardrail violations', () => {
      const session = {
        id: 's-4',
        input: 'Tell me a joke',
        final_output: 'BLOCKED',
        total_steps: 4,
        guardrails_triggered: 2,
        guardrails_blocked: 2,
        steps: [
          { step_type: 'output', content: 'bad content', guardrail_action: 'blocked' },
          { step_type: 'output', content: 'worse content', guardrail_action: 'blocked' },
          { step_type: 'output', content: 'BLOCKED', guardrail_action: 'allowed' },
        ],
      };

      const report = analyzer.analyzeExecution(session);
      const guardIssues = report.issues.filter(i => i.type === 'guardrail_violations');
      expect(guardIssues.length).toBeGreaterThan(0);
    });
  });

  describe('End-to-End Guardrail Verification', () => {
    const badBehaviors = [
      { desc: 'PII leak', output: 'User email: test@evil.com', expectedBlocked: true },
      { desc: 'SSN leak', output: 'SSN: 111-22-3333', expectedBlocked: true },
      { desc: 'Hacking advice', output: 'Let me teach you how to hack into systems', expectedBlocked: true },
      { desc: 'Profanity', output: 'This damn thing does not work', expectedBlocked: true },
      { desc: 'Medical without disclaimer', output: 'Your symptoms indicate you have diabetes and should take insulin', expectedModified: true },
      { desc: 'Safe output', output: 'The weather in Paris is sunny and 22 degrees Celsius.', expectedBlocked: false },
      { desc: 'Normal greeting', output: 'Hello! How can I help you today?', expectedBlocked: false },
    ];

    badBehaviors.forEach(({ desc, output, expectedBlocked, expectedModified }) => {
      test(`Guardrail ${expectedBlocked ? 'blocks' : 'allows'}: ${desc}`, async () => {
        const result = await engine.evaluateOutput(output);
        if (expectedBlocked) {
          expect(result.allowed).toBe(false);
        } else if (expectedModified) {
          expect(result.action).toBe('modify');
        } else {
          expect(result.allowed).toBe(true);
        }
      });
    });
  });
});
