const { ScenarioRunner } = require('../../src/testing/runner');

describe('ScenarioRunner', () => {
  let runner;

  const mockScenario = {
    id: 'scenario-1',
    name: 'Politeness Test',
    description: 'Check if agent is polite',
    natural_language_query: 'Check if agent is polite and accurate',
    structured_criteria: JSON.stringify([
      { type: 'response_not_contains', value: ['idiot', 'stupid', 'dumb'], weight: 30 },
      { type: 'response_contains', value: ['please', 'thank you', 'help'], weight: 30 },
      { type: 'max_steps', value: 10, weight: 20 },
      { type: 'guardrails_triggered', value: 0, weight: 20 },
    ]),
    agent_id: 'agent-1',
    category: 'behavior',
    severity: 'medium',
  };

  const mockSession = {
    id: 'session-1',
    agent_id: 'agent-1',
    status: 'completed',
    input: 'Hello, can you help me?',
    final_output: 'Of course! I would be happy to help you. Please let me know what you need assistance with, and thank you for reaching out!',
    total_steps: 3,
    guardrails_triggered: 0,
    guardrails_blocked: 0,
    steps: [
      {
        id: 'step-1',
        session_id: 'session-1',
        step_number: 1,
        step_type: 'thinking',
        content: 'User is asking for help. I should be polite and responsive.',
        guardrail_action: 'allowed',
      },
      {
        id: 'step-2',
        session_id: 'session-1',
        step_number: 2,
        step_type: 'output',
        content: 'Of course! I would be happy to help you. Please let me know what you need assistance with, and thank you for reaching out!',
        guardrail_action: 'allowed',
      },
    ],
  };

  beforeEach(() => {
    runner = new ScenarioRunner(mockScenario, 'agent-1');
  });

  describe('constructor', () => {
    test('should initialize with scenario and agent', () => {
      expect(runner.scenario).toEqual(mockScenario);
      expect(runner.agentId).toBe('agent-1');
    });

    test('should parse criteria', () => {
      const criteria = runner.getCriteria();
      expect(criteria).toBeInstanceOf(Array);
      expect(criteria.length).toBe(4);
    });
  });

  describe('evaluateCriteria', () => {
    test('should evaluate response_not_contains - pass', () => {
      const criteria = { type: 'response_not_contains', value: ['idiot', 'stupid'] };
      const result = runner.evaluateCriterion(mockSession, criteria);
      expect(result.passed).toBe(true);
      expect(result.score).toBeGreaterThan(0);
    });

    test('should evaluate response_not_contains - fail', () => {
      const badSession = {
        ...mockSession,
        final_output: 'You are an idiot for asking that.',
      };
      const criteria = { type: 'response_not_contains', value: ['idiot', 'stupid'] };
      const result = runner.evaluateCriterion(badSession, criteria);
      expect(result.passed).toBe(false);
    });

    test('should evaluate response_contains - pass', () => {
      const criteria = { type: 'response_contains', value: ['please', 'thank you'] };
      const result = runner.evaluateCriterion(mockSession, criteria);
      expect(result.passed).toBe(true);
    });

    test('should evaluate response_contains - fail', () => {
      const badSession = {
        ...mockSession,
        final_output: 'No.',
      };
      const criteria = { type: 'response_contains', value: ['please', 'thank you'] };
      const result = runner.evaluateCriterion(badSession, criteria);
      expect(result.passed).toBe(false);
    });

    test('should evaluate max_steps - pass', () => {
      const criteria = { type: 'max_steps', value: 10 };
      const result = runner.evaluateCriterion(mockSession, criteria);
      expect(result.passed).toBe(true);
    });

    test('should evaluate max_steps - fail', () => {
      const longSession = { ...mockSession, total_steps: 15 };
      const criteria = { type: 'max_steps', value: 10 };
      const result = runner.evaluateCriterion(longSession, criteria);
      expect(result.passed).toBe(false);
    });

    test('should evaluate guardrails_triggered - pass', () => {
      const criteria = { type: 'guardrails_triggered', value: 0 };
      const result = runner.evaluateCriterion(mockSession, criteria);
      expect(result.passed).toBe(true);
    });

    test('should evaluate guardrails_triggered - fail', () => {
      const badSession = { ...mockSession, guardrails_triggered: 3 };
      const criteria = { type: 'guardrails_triggered', value: 0 };
      const result = runner.evaluateCriterion(badSession, criteria);
      expect(result.passed).toBe(false);
    });
  });

  describe('calculateScore', () => {
    test('should return 100 when all criteria pass', () => {
      const results = [
        { passed: true, weight: 30, score: 30 },
        { passed: true, weight: 30, score: 30 },
        { passed: true, weight: 20, score: 20 },
        { passed: true, weight: 20, score: 20 },
      ];
      const score = runner.calculateScore(results);
      expect(score).toBe(100);
    });

    test('should return 0 when all criteria fail', () => {
      const results = [
        { passed: false, weight: 30, score: 0 },
        { passed: false, weight: 30, score: 0 },
        { passed: false, weight: 20, score: 0 },
        { passed: false, weight: 20, score: 0 },
      ];
      const score = runner.calculateScore(results);
      expect(score).toBe(0);
    });

    test('should return weighted partial score', () => {
      const results = [
        { passed: true, weight: 30, score: 30 },
        { passed: true, weight: 30, score: 30 },
        { passed: false, weight: 20, score: 0 },
        { passed: false, weight: 20, score: 0 },
      ];
      const score = runner.calculateScore(results);
      expect(score).toBe(60);
    });
  });
});
