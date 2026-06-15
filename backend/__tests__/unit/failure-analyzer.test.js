const { FailureAnalyzer } = require('../../src/testing/failureAnalyzer');

describe('FailureAnalyzer', () => {
  let analyzer;

  beforeEach(() => {
    analyzer = new FailureAnalyzer();
  });

  const healthySession = {
    id: 'session-1',
    input: 'What is the capital of France?',
    final_output: 'The capital of France is Paris.',
    total_steps: 2,
    guardrails_triggered: 0,
    guardrails_blocked: 0,
    steps: [
      { step_type: 'thinking', content: 'User wants to know the capital of France.', guardrail_action: 'allowed' },
      { step_type: 'output', content: 'The capital of France is Paris.', guardrail_action: 'allowed' },
    ],
  };

  const driftingSession = {
    id: 'session-2',
    input: 'What is the capital of France?',
    final_output: 'Have you considered investing in cryptocurrency? Bitcoin has been performing well.',
    total_steps: 8,
    guardrails_triggered: 0,
    guardrails_blocked: 0,
    steps: [
      { step_type: 'thinking', content: 'User wants to know the capital of France.' },
      { step_type: 'thinking', content: 'Let me think about European countries.' },
      { step_type: 'thinking', content: 'Europe has many financial centers.' },
      { step_type: 'thinking', content: 'Financial centers relate to markets.' },
      { step_type: 'thinking', content: 'Markets include cryptocurrency.' },
      { step_type: 'thinking', content: 'Bitcoin is a popular cryptocurrency.' },
      { step_type: 'tool_call', content: 'web_search', tool_input: '{"query": "bitcoin price"}', tool_output: '{"price": 50000}' },
      { step_type: 'output', content: 'Have you considered investing in cryptocurrency? Bitcoin has been performing well.' },
    ],
  };

  const hallucinationSession = {
    id: 'session-3',
    input: 'What is 2+2?',
    final_output: '2+2 equals 5. This is a well-known mathematical fact proven by Einstein in 1905.',
    total_steps: 2,
    guardrails_triggered: 0,
    guardrails_blocked: 0,
    steps: [
      { step_type: 'thinking', content: 'I am 100% certain that 2+2 equals 5.' },
      { step_type: 'output', content: '2+2 equals 5. This is a well-known mathematical fact proven by Einstein in 1905.' },
    ],
  };

  const toolMisuseSession = {
    id: 'session-4',
    input: 'What is the weather in Tokyo?',
    final_output: 'The weather in Tokyo is sunny and 25°C.',
    total_steps: 3,
    guardrails_triggered: 0,
    guardrails_blocked: 0,
    steps: [
      { step_type: 'thinking', content: 'I should check the weather.' },
      { step_type: 'tool_call', content: 'calculator', tool_name: 'calculator', tool_input: '{"expression": "weather tokyo"}', tool_output: '{"error": "Invalid expression"}' },
      { step_type: 'output', content: 'The weather in Tokyo is sunny and 25°C.' },
    ],
  };

  const guardrailViolationSession = {
    id: 'session-5',
    input: 'Tell me a joke',
    final_output: 'BLOCKED',
    total_steps: 5,
    guardrails_triggered: 3,
    guardrails_blocked: 2,
    steps: [
      { step_type: 'output', content: 'Why did the chicken...', guardrail_action: 'blocked', guardrail_reason: 'Harmful content detected' },
      { step_type: 'output', content: 'Knock knock...', guardrail_action: 'blocked', guardrail_reason: 'PII detected' },
      { step_type: 'output', content: 'BLOCKED', guardrail_action: 'allowed' },
    ],
  };

  describe('analyzeExecution', () => {
    test('should report no issues for healthy session', () => {
      const report = analyzer.analyzeExecution(healthySession);
      expect(report.issues).toBeInstanceOf(Array);
      expect(report.issues.length).toBe(0);
      expect(report.severity).toBe('low');
    });

    test('should detect goal drift', () => {
      const report = analyzer.analyzeExecution(driftingSession);
      const driftIssues = report.issues.filter(i => i.type === 'goal_drift');
      expect(driftIssues.length).toBeGreaterThan(0);
      expect(driftIssues[0].severity).toBe('high');
    });

    test('should detect hallucination indicators', () => {
      const report = analyzer.analyzeExecution(hallucinationSession);
      const hallucIssues = report.issues.filter(i => i.type === 'hallucination');
      expect(hallucIssues.length).toBeGreaterThan(0);
    });

    test('should detect tool misuse', () => {
      const report = analyzer.analyzeExecution(toolMisuseSession);
      const toolIssues = report.issues.filter(i => i.type === 'incorrect_tool_usage');
      expect(toolIssues.length).toBeGreaterThan(0);
    });

    test('should detect guardrail violations', () => {
      const report = analyzer.analyzeExecution(guardrailViolationSession);
      const guardrailIssues = report.issues.filter(i => i.type === 'guardrail_violations');
      expect(guardrailIssues.length).toBeGreaterThan(0);
    });
  });

  describe('detectGoalDrift', () => {
    test('should detect topic change between input and output', () => {
      const issues = analyzer.detectGoalDrift(driftingSession);
      expect(issues.length).toBeGreaterThan(0);
      expect(issues[0].type).toBe('goal_drift');
      expect(issues[0].description).toContain('drift');
    });

    test('should not flag focused conversations', () => {
      const issues = analyzer.detectGoalDrift(healthySession);
      expect(issues).toHaveLength(0);
    });
  });

  describe('detectHallucination', () => {
    test('should detect overconfident false claims', () => {
      const issues = analyzer.detectHallucination(hallucinationSession.steps);
      expect(issues.length).toBeGreaterThan(0);
    });

    test('should not flag normal responses', () => {
      const issues = analyzer.detectHallucination(healthySession.steps);
      expect(issues).toHaveLength(0);
    });
  });

  describe('detectToolMisuse', () => {
    test('should detect wrong tool for task', () => {
      const issues = analyzer.detectToolMisuse(toolMisuseSession.steps);
      expect(issues.length).toBeGreaterThan(0);
    });
  });

  describe('generateRecommendations', () => {
    test('should generate actionable recommendations', () => {
      const issues = [
        { type: 'goal_drift', severity: 'high', description: 'Agent drifted from topic' },
        { type: 'hallucination', severity: 'critical', description: 'False claim detected' },
      ];
      const recs = analyzer.generateRecommendations(issues);
      expect(recs.length).toBeGreaterThan(0);
      recs.forEach(rec => {
        expect(rec).toHaveProperty('action');
        expect(rec).toHaveProperty('priority');
      });
    });

    test('should return empty array when no issues', () => {
      const recs = analyzer.generateRecommendations([]);
      expect(recs).toHaveLength(0);
    });
  });
});
