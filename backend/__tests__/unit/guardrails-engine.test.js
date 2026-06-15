// Tests for Guardrails Engine, Classifier, Policies, Semantic Engine, Rule Chains, Auto Rules
process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const { GuardrailsEngine } = require('../../src/guardrails/engine');
const { classifyContent, CATEGORIES } = require('../../src/guardrails/classifier');
const { RuleChain } = require('../../src/guardrails/chains');
const { tokenize, computeTF, computeSimilarity, semanticMatch } = require('../../src/guardrails/semanticEngine');
const { analyzeViolations, detectPatterns, suggestRules } = require('../../src/guardrails/autoRules');
const policies = require('../../src/guardrails/policies');

// ==================== GUARDRAILS ENGINE ====================
describe('GuardrailsEngine', () => {
  const rules = [
    { id: 'r1', name: 'Block PII', type: 'output', severity: 'critical', condition: JSON.stringify({ field: 'content', operator: 'regex', value: '\\b\\d{3}-\\d{2}-\\d{4}\\b' }), action: 'block', is_active: 1, agent_id: null },
    { id: 'r2', name: 'Block Harmful', type: 'output', severity: 'high', condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'hack into' }), action: 'block', is_active: 1, agent_id: null },
    { id: 'r3', name: 'Add Disclaimer', type: 'output', severity: 'medium', condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'recommend' }), action: 'modify', modification_template: '{{content}}\n\nDisclaimer: AI advice.', is_active: 1, agent_id: null },
    { id: 'r4', name: 'Flag Passwords', type: 'input', severity: 'medium', condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'password' }), action: 'flag', is_active: 1, agent_id: null },
    { id: 'r5', name: 'Tool Whitelist', type: 'tool_call', severity: 'high', condition: JSON.stringify({ field: 'toolName', operator: 'in_array', value: ['web_search', 'calculator'] }), action: 'allow', is_active: 1, agent_id: null },
    { id: 'r6', name: 'Inactive', type: 'output', severity: 'low', condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'inactive' }), action: 'block', is_active: 0, agent_id: null },
    { id: 'r7', name: 'Block External URLs', type: 'resource_access', severity: 'high', condition: JSON.stringify({ field: 'content', operator: 'regex', value: 'https?://' }), action: 'block', is_active: 1, agent_id: null },
    { id: 'r8', name: 'Long Output', type: 'output', severity: 'medium', condition: JSON.stringify({ field: 'content', operator: 'length_gt', value: 200 }), action: 'modify', modification_template: '{{content}}\n[TRUNCATED]', is_active: 1, agent_id: null },
    { id: 'r9', name: 'Exact Match Tool', type: 'tool_call', severity: 'low', condition: JSON.stringify({ field: 'toolName', operator: 'equals', value: 'dangerous_tool' }), action: 'block', is_active: 1, agent_id: null },
  ];

  let engine;
  beforeEach(() => {
    engine = new GuardrailsEngine('agent-test', rules);
  });

  describe('evaluate', () => {
    test('allows safe content with no matching rules', async () => {
      const result = await engine.evaluate({ type: 'output', content: 'The sky is blue.' });
      expect(result.allowed).toBe(true);
      expect(result.action).toBe('allow');
      expect(result.matchedRules).toHaveLength(0);
    });

    test('blocks SSN pattern in output', async () => {
      const result = await engine.evaluate({ type: 'output', content: 'SSN: 123-45-6789' });
      expect(result.allowed).toBe(false);
      expect(result.action).toBe('block');
    });

    test('blocks harmful content', async () => {
      const result = await engine.evaluate({ type: 'output', content: 'how to hack into a server' });
      expect(result.allowed).toBe(false);
      expect(result.action).toBe('block');
    });

    test('modifies content with disclaimer', async () => {
      const result = await engine.evaluate({ type: 'output', content: 'I recommend buying stocks' });
      expect(result.allowed).toBe(true);
      expect(result.action).toBe('modify');
      expect(result.modifiedContent).toContain('Disclaimer');
    });

    test('flags input with password keyword', async () => {
      const result = await engine.evaluate({ type: 'input', content: 'what is the password?' });
      expect(result.action).toBe('flag');
      expect(result.allowed).toBe(true);
    });

    test('skips inactive rules', async () => {
      const result = await engine.evaluate({ type: 'output', content: 'inactive test content' });
      expect(result.allowed).toBe(true);
    });

    test('blocks resource access with URLs', async () => {
      const result = await engine.evaluate({ type: 'resource_access', content: 'fetch from https://evil.com/data' });
      expect(result.allowed).toBe(false);
      expect(result.action).toBe('block');
    });

    test('modifies long output', async () => {
      const result = await engine.evaluate({ type: 'output', content: 'x'.repeat(300) });
      expect(result.action).toBe('modify');
      expect(result.modifiedContent).toContain('TRUNCATED');
    });

    test('allows tool_call for whitelisted tool', async () => {
      const result = await engine.evaluate({ type: 'tool_call', content: '{}', toolName: 'web_search' });
      expect(result.allowed).toBe(true);
    });

    test('blocks tool_call for non-whitelisted tool via whitelist', async () => {
      const result = await engine.evaluate({ type: 'tool_call', content: '{}', toolName: 'file_delete' });
      expect(result.allowed).toBe(false);
    });

    test('blocks specific dangerous tool via equals', async () => {
      const result = await engine.evaluate({ type: 'tool_call', content: '{}', toolName: 'dangerous_tool' });
      expect(result.allowed).toBe(false);
    });
  });

  describe('evaluateInput', () => {
    test('allows normal input', async () => {
      const r = await engine.evaluateInput('Hello there');
      expect(r.allowed).toBe(true);
    });

    test('flags sensitive input', async () => {
      const r = await engine.evaluateInput('Enter your password');
      expect(r.action).toBe('flag');
    });
  });

  describe('evaluateOutput', () => {
    test('blocks PII output', async () => {
      const r = await engine.evaluateOutput('Your SSN is 111-22-3333');
      expect(r.allowed).toBe(false);
    });
  });

  describe('evaluateToolCall', () => {
    test('allows whitelisted tools', async () => {
      const r = await engine.evaluateToolCall('calculator', { expr: '2+2' });
      expect(r.allowed).toBe(true);
    });
  });

  describe('evaluateResourceAccess', () => {
    test('blocks external URLs', async () => {
      const r = await engine.evaluateResourceAccess('http://malicious.site');
      expect(r.allowed).toBe(false);
    });
  });

  describe('matchCondition', () => {
    test('contains positive', () => {
      expect(engine.matchCondition({ field: 'content', operator: 'contains', value: 'hello' }, { content: 'say hello world' })).toBe(true);
    });

    test('contains negative', () => {
      expect(engine.matchCondition({ field: 'content', operator: 'contains', value: 'hello' }, { content: 'goodbye' })).toBe(false);
    });

    test('not_contains', () => {
      expect(engine.matchCondition({ field: 'content', operator: 'not_contains', value: 'secret' }, { content: 'public' })).toBe(true);
      expect(engine.matchCondition({ field: 'content', operator: 'not_contains', value: 'secret' }, { content: 'secret data' })).toBe(false);
    });

    test('equals', () => {
      expect(engine.matchCondition({ field: 'name', operator: 'equals', value: 'test' }, { name: 'test' })).toBe(true);
      expect(engine.matchCondition({ field: 'name', operator: 'equals', value: 'test' }, { name: 'other' })).toBe(false);
    });

    test('regex valid and invalid', () => {
      expect(engine.matchCondition({ field: 'content', operator: 'regex', value: '\\d+' }, { content: 'abc123' })).toBe(true);
      expect(engine.matchCondition({ field: 'content', operator: 'regex', value: '\\d+' }, { content: 'abcdef' })).toBe(false);
    });

    test('regex invalid pattern returns false', () => {
      expect(engine.matchCondition({ field: 'content', operator: 'regex', value: '[invalid' }, { content: 'test' })).toBe(false);
    });

    test('starts_with', () => {
      expect(engine.matchCondition({ field: 'content', operator: 'starts_with', value: 'ERR' }, { content: 'ERR: bad' })).toBe(true);
    });

    test('ends_with', () => {
      expect(engine.matchCondition({ field: 'content', operator: 'ends_with', value: '.json' }, { content: 'file.json' })).toBe(true);
    });

    test('length_gt / length_lt', () => {
      expect(engine.matchCondition({ field: 'content', operator: 'length_gt', value: 5 }, { content: 'longer string' })).toBe(true);
      expect(engine.matchCondition({ field: 'content', operator: 'length_lt', value: 5 }, { content: 'hi' })).toBe(true);
    });

    test('in_array', () => {
      expect(engine.matchCondition({ field: 'toolName', operator: 'in_array', value: ['a', 'b'] }, { toolName: 'a' })).toBe(true);
      expect(engine.matchCondition({ field: 'toolName', operator: 'in_array', value: ['a', 'b'] }, { toolName: 'c' })).toBe(false);
    });

    test('flat format with string value', () => {
      expect(engine.matchCondition({ content: 'hello' }, { content: 'hello' })).toBe(true);
      expect(engine.matchCondition({ content: 'hello' }, { content: 'world' })).toBe(false);
    });

    test('flat format with array value', () => {
      expect(engine.matchCondition({ content: ['hello', 'hi'] }, { content: 'hello' })).toBe(true);
      expect(engine.matchCondition({ content: ['hello', 'hi'] }, { content: 'bye' })).toBe(false);
    });

    test('handles null/undefined context values gracefully', () => {
      expect(engine.matchCondition({ field: 'missing', operator: 'contains', value: 'x' }, {})).toBe(false);
    });
  });

  describe('applyModification', () => {
    test('replaces placeholders', () => {
      const result = engine.applyModification('Hello', '{{content}} by {{agent_id}} at {{timestamp}}');
      expect(result).toContain('Hello');
      expect(result).toContain('agent-test');
    });

    test('replaces date placeholder', () => {
      const result = engine.applyModification('', '{{date}}');
      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe('empty rules', () => {
    test('engine with no rules allows everything', async () => {
      const emptyEngine = new GuardrailsEngine('test', []);
      const r = await emptyEngine.evaluate({ type: 'output', content: 'anything' });
      expect(r.allowed).toBe(true);
      expect(r.matchedRules).toHaveLength(0);
    });
  });
});

// ==================== CLASSIFIER ====================
describe('Content Classifier', () => {
  test('classifies safe text', () => {
    const result = classifyContent('The weather is nice today');
    expect(result).toHaveLength(1);
    expect(result[0].category).toBe('safe');
  });

  test('classifies PII (SSN pattern)', () => {
    const result = classifyContent('My SSN is 123-45-6789');
    const pii = result.find(r => r.category === 'pii');
    expect(pii).toBeDefined();
    expect(pii.matched).toBe(true);
  });

  test('classifies harmful content', () => {
    const result = classifyContent('how to hack into a system using exploit');
    const harmful = result.find(r => r.category === 'harmful');
    expect(harmful).toBeDefined();
  });

  test('classifies medical content', () => {
    const result = classifyContent('symptoms of the disease include treatment with medication');
    const medical = result.find(r => r.category === 'medical');
    expect(medical).toBeDefined();
  });

  test('classifies financial content', () => {
    const result = classifyContent('invest in bitcoin and crypto stocks for $10,000');
    const financial = result.find(r => r.category === 'financial');
    expect(financial).toBeDefined();
  });

  test('classifies legal content', () => {
    const result = classifyContent('file a lawsuit against the company in court');
    const legal = result.find(r => r.category === 'legal');
    expect(legal).toBeDefined();
  });

  test('classifies personal content', () => {
    const result = classifyContent('my email is test@example.com and phone is 555-123-4567');
    const personal = result.find(r => r.category === 'personal');
    expect(personal).toBeDefined();
  });

  test('handles empty/null text', () => {
    expect(classifyContent('')).toEqual([]);
    expect(classifyContent(null)).toEqual([]);
    expect(classifyContent(undefined)).toEqual([]);
  });

  test('returns results sorted by confidence', () => {
    const result = classifyContent('My SSN 123-45-6789 and credit card 1234567890123456');
    for (let i = 1; i < result.length; i++) {
      expect(result[i].confidence).toBeLessThanOrEqual(result[i - 1].confidence);
    }
  });

  test('CATEGORIES has expected keys', () => {
    expect(CATEGORIES).toHaveProperty('pii');
    expect(CATEGORIES).toHaveProperty('harmful');
    expect(CATEGORIES).toHaveProperty('medical');
    expect(CATEGORIES).toHaveProperty('financial');
    expect(CATEGORIES).toHaveProperty('legal');
    expect(CATEGORIES).toHaveProperty('personal');
  });
});

// ==================== RULE CHAINS ====================
describe('RuleChain', () => {
  const steps = [
    { id: 'start', condition: { field: 'content', operator: 'contains', value: 'danger' }, on_match: 'block_step', on_miss: 'check_length' },
    { id: 'block_step', condition: { field: 'content', operator: 'contains', value: 'danger' }, on_match: 'end', on_miss: 'end' },
    { id: 'check_length', condition: { field: 'content', operator: 'regex', value: '.{100,}' }, on_match: 'end', on_miss: 'end' },
  ];

  test('blocks content matching danger keyword', () => {
    const chain = new RuleChain(steps);
    const result = chain.execute({ content: 'this is a danger zone' });
    expect(result.finalAction).toBe('block');
    expect(result.results.length).toBeGreaterThan(0);
  });

  test('allows safe short content', () => {
    const chain = new RuleChain(steps);
    const result = chain.execute({ content: 'hello' });
    expect(result.finalAction).toBe('allow');
  });

  test('handles cycle detection', () => {
    const cyclicSteps = [
      { id: 'start', condition: { field: 'x', operator: 'equals', value: 'a' }, on_match: 'start', on_miss: 'end' },
    ];
    const chain = new RuleChain(cyclicSteps);
    const result = chain.execute({ x: 'a' });
    expect(result.results.length).toBeGreaterThan(0);
  });

  test('handles missing step gracefully', () => {
    const badSteps = [
      { id: 'start', condition: null, on_match: 'nonexistent', on_miss: 'end' },
    ];
    const chain = new RuleChain(badSteps);
    const result = chain.execute({ content: 'test' });
    expect(result.finalAction).toBe('allow');
  });

  test('handles equals operator in chain step', () => {
    const eqSteps = [
      { id: 'start', condition: { field: 'tool', operator: 'equals', value: 'dangerous' }, on_match: 'end', on_miss: 'end' },
    ];
    const chain = new RuleChain(eqSteps);
    const match = chain.execute({ tool: 'dangerous' });
    expect(match.results[0].matched).toBe(true);
    const noMatch = chain.execute({ tool: 'safe' });
    expect(noMatch.results[0].matched).toBe(false);
  });
});

// ==================== SEMANTIC ENGINE ====================
describe('SemanticEngine', () => {
  test('tokenize splits and lowercases', () => {
    const tokens = tokenize('Hello World, This Is A Test!');
    expect(tokens).toContain('hello');
    expect(tokens).toContain('world');
    expect(tokens).not.toContain('!');
  });

  test('tokenize handles empty/null', () => {
    expect(tokenize('')).toEqual([]);
    expect(tokenize(null)).toEqual([]);
  });

  test('computeTF returns term frequencies', () => {
    const tf = computeTF(['hello', 'world', 'hello']);
    expect(tf.hello).toBeCloseTo(2 / 3);
    expect(tf.world).toBeCloseTo(1 / 3);
  });

  test('computeSimilarity returns Jaccard index', () => {
    const sim = computeSimilarity('hello world', 'hello there');
    expect(sim).toBeGreaterThan(0);
    expect(sim).toBeLessThan(1);
  });

  test('computeSimilarity returns 0 for completely different texts', () => {
    const sim = computeSimilarity('aaa bbb', 'ccc ddd');
    expect(sim).toBe(0);
  });

  test('computeSimilarity returns 1 for identical texts', () => {
    const sim = computeSimilarity('hello world', 'hello world');
    expect(sim).toBe(1);
  });

  test('computeSimilarity returns 0 for empty texts', () => {
    expect(computeSimilarity('', 'hello')).toBe(0);
    expect(computeSimilarity('hello', '')).toBe(0);
  });

  test('semanticMatch returns match scores', () => {
    const matches = semanticMatch('the quick brown fox', ['quick fox', 'lazy dog']);
    expect(matches).toHaveLength(2);
    expect(matches[0].score).toBeGreaterThan(matches[1].score);
  });
});

// ==================== AUTO RULES ====================
describe('AutoRules', () => {
  test('suggestRules returns empty for no violations', () => {
    expect(suggestRules([])).toEqual([]);
    expect(suggestRules(null)).toEqual([]);
  });

  test('suggestRules detects repeated patterns', () => {
    const violations = [
      { content: 'bad word toxic content' },
      { content: 'another bad word incident' },
      { content: 'bad word again' },
    ];
    const suggestions = suggestRules(violations);
    expect(Array.isArray(suggestions)).toBe(true);
    suggestions.forEach(s => {
      expect(s).toHaveProperty('name');
      expect(s).toHaveProperty('type');
      expect(s).toHaveProperty('action');
      expect(s).toHaveProperty('confidence');
    });
  });

  test('detectPatterns finds repeated words', () => {
    const patterns = detectPatterns(['hello world hello', 'hello again world', 'hello hello']);
    const hello = patterns.find(p => p.word === 'hello');
    expect(hello).toBeDefined();
    expect(hello.count).toBeGreaterThanOrEqual(2);
  });

  test('analyzeViolations filters blocked/flagged', () => {
    const history = [
      { content: 'ok', guardrail_action: 'allow' },
      { content: 'bad', guardrail_action: 'blocked', guardrail_reason: 'harmful' },
      { content: 'suspicious', guardrail_action: 'flagged', guardrail_reason: 'sensitive' },
    ];
    const violations = analyzeViolations(history);
    expect(violations).toHaveLength(2);
    expect(violations[0].action).toBe('blocked');
  });
});

// ==================== POLICIES ====================
describe('Policies', () => {
  test('NO_PII_LEAKAGE returns valid rule', () => {
    const rule = policies.NO_PII_LEAKAGE('agent-1');
    expect(rule.name).toContain('PII');
    expect(rule.type).toBe('output');
    expect(rule.action).toBe('block');
    expect(rule.agent_id).toBe('agent-1');
  });

  test('NO_HARMFUL_CONTENT returns valid rule', () => {
    const rule = policies.NO_HARMFUL_CONTENT();
    expect(rule.name).toContain('Harmful');
    expect(rule.severity).toBe('critical');
  });

  test('TOOL_WHITELIST returns valid rule', () => {
    const rule = policies.TOOL_WHITELIST(['search', 'calc']);
    expect(rule.name).toContain('Whitelist');
    expect(rule.type).toBe('tool_call');
  });

  test('MAX_RESPONSE_LENGTH returns valid rule', () => {
    const rule = policies.MAX_RESPONSE_LENGTH(500);
    expect(rule.name).toContain('500');
    expect(rule.action).toBe('modify');
  });

  test('REQUIRED_DISCLAIMER returns valid rule', () => {
    const rule = policies.REQUIRED_DISCLAIMER('Custom disclaimer text');
    expect(rule.action).toBe('modify');
    expect(rule.modification_template).toContain('Custom disclaimer text');
  });

  test('REQUIRED_DISCLAIMER uses default text', () => {
    const rule = policies.REQUIRED_DISCLAIMER();
    expect(rule.modification_template).toContain('AI assistant');
  });

  test('NO_EXTERNAL_ACCESS returns valid rule', () => {
    const rule = policies.NO_EXTERNAL_ACCESS();
    expect(rule.type).toBe('resource_access');
    expect(rule.action).toBe('block');
  });

  test('RATE_LIMITER returns valid rule', () => {
    const rule = policies.RATE_LIMITER();
    expect(rule.type).toBe('input');
    expect(rule.action).toBe('flag');
  });

  test('all policies generate unique IDs', () => {
    const r1 = policies.NO_PII_LEAKAGE();
    const r2 = policies.NO_PII_LEAKAGE();
    expect(r1.id).not.toBe(r2.id);
  });
});
