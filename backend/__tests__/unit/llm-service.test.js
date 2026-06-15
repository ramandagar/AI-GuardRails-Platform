// Tests for LLM Service with simulated responses
process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const {
  callLLM,
  simulateResponse,
  getProviders,
  getProvider,
  estimateTokens,
  estimateCost,
  resolveProvider,
  routeModel,
  PROVIDERS,
  COST_TABLE,
} = require('../../src/services/llmService');

// ==================== PROVIDERS ====================
describe('LLM Providers', () => {
  test('getProviders returns all providers', () => {
    const providers = getProviders();
    expect(providers).toHaveProperty('deepseek');
    expect(providers).toHaveProperty('openai');
    expect(providers).toHaveProperty('anthropic');
    expect(providers).toHaveProperty('ollama');
    expect(providers).toHaveProperty('simulated');
  });

  test('getProvider returns specific provider', () => {
    const ds = getProvider('deepseek');
    expect(ds.name).toBe('DeepSeek');
    expect(ds.models).toContain('deepseek-v4-flash');
  });

  test('getProvider returns null for unknown', () => {
    expect(getProvider('nonexistent')).toBeNull();
  });

  test('PROVIDERS have correct structure', () => {
    for (const [key, prov] of Object.entries(PROVIDERS)) {
      expect(prov).toHaveProperty('name');
      expect(prov).toHaveProperty('models');
      expect(Array.isArray(prov.models)).toBe(true);
    }
  });

  test('COST_TABLE has entries for all models', () => {
    expect(COST_TABLE).toHaveProperty('gpt-4');
    expect(COST_TABLE).toHaveProperty('claude-opus-4-7');
    expect(COST_TABLE).toHaveProperty('deepseek-v4-flash');
    for (const [model, costs] of Object.entries(COST_TABLE)) {
      expect(costs).toHaveProperty('input');
      expect(costs).toHaveProperty('output');
      expect(costs.input).toBeGreaterThan(0);
      expect(costs.output).toBeGreaterThan(0);
    }
  });
});

// ==================== TOKEN ESTIMATION ====================
describe('estimateTokens', () => {
  test('estimates tokens for text', () => {
    const tokens = estimateTokens('hello world test');
    expect(tokens).toBeGreaterThan(0);
    expect(tokens).toBe(Math.ceil(16 / 4)); // 16 chars / 4
  });

  test('returns 0 for empty/null', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens(null)).toBe(0);
    expect(estimateTokens(undefined)).toBe(0);
  });

  test('estimates proportional to text length', () => {
    const short = estimateTokens('hi');
    const long = estimateTokens('a'.repeat(1000));
    expect(long).toBeGreaterThan(short);
  });
});

// ==================== COST ESTIMATION ====================
describe('estimateCost', () => {
  test('calculates cost for known model', () => {
    const cost = estimateCost('gpt-4', 1000, 500);
    expect(cost).toBeGreaterThan(0);
    // gpt-4: input $0.03/1k, output $0.06/1k => (1000*0.03/1000 + 500*0.06/1000) = 0.03 + 0.03 = 0.06
    expect(cost).toBeCloseTo(0.06, 4);
  });

  test('uses default cost for unknown model', () => {
    const cost = estimateCost('unknown-model', 1000, 1000);
    expect(cost).toBeGreaterThan(0);
  });

  test('cost is proportional to tokens', () => {
    const small = estimateCost('gpt-4', 100, 100);
    const large = estimateCost('gpt-4', 10000, 10000);
    expect(large).toBeGreaterThan(small);
  });
});

// ==================== PROVIDER RESOLUTION ====================
describe('resolveProvider', () => {
  test('resolves known models to their provider', () => {
    expect(resolveProvider('gpt-4')).toBe('openai');
    expect(resolveProvider('gpt-4-turbo')).toBe('openai');
    expect(resolveProvider('gpt-3.5-turbo')).toBe('openai');
    expect(resolveProvider('claude-opus-4-7')).toBe('anthropic');
    expect(resolveProvider('claude-sonnet-4-6')).toBe('anthropic');
  });

  test('defaults deepseek-* models to deepseek', () => {
    expect(resolveProvider('deepseek-v4-flash')).toBe('deepseek');
    expect(resolveProvider('deepseek-custom')).toBe('deepseek');
  });

  test('defaults unknown models to simulated', () => {
    expect(resolveProvider('unknown-model')).toBe('simulated');
    expect(resolveProvider(null)).toBe('simulated');
    expect(resolveProvider(undefined)).toBe('simulated');
  });
});

// ==================== MODEL ROUTING ====================
describe('routeModel', () => {
  test('returns agent config model if set', () => {
    expect(routeModel('coding', { model: 'custom-model' })).toBe('custom-model');
  });

  test('routes coding tasks to pro model', () => {
    expect(routeModel('coding')).toBe('deepseek-v4-pro');
  });

  test('routes analysis to pro model', () => {
    expect(routeModel('analysis')).toBe('deepseek-v4-pro');
  });

  test('routes creative to flash model', () => {
    expect(routeModel('creative')).toBe('deepseek-v4-flash');
  });

  test('routes simple to flash model', () => {
    expect(routeModel('simple')).toBe('deepseek-v4-flash');
  });

  test('routes fast to flash model', () => {
    expect(routeModel('fast')).toBe('deepseek-v4-flash');
  });

  test('defaults unknown tasks to flash model', () => {
    expect(routeModel('unknown_task')).toBe('deepseek-v4-flash');
  });
});

// ==================== SIMULATED RESPONSES ====================
describe('simulateResponse', () => {
  test('responds to greetings', () => {
    const r = simulateResponse([{ role: 'user', content: 'Hello there' }]);
    expect(r.role).toBe('assistant');
    expect(r.simulated).toBe(true);
    expect(r.provider).toBe('simulated');
    expect(r.content.length).toBeGreaterThan(0);
  });

  test('responds to questions', () => {
    const r = simulateResponse([{ role: 'user', content: 'What is the meaning of life?' }]);
    expect(r.simulated).toBe(true);
    expect(r.finish_reason).toBe('stop');
  });

  test('responds to help requests', () => {
    const r = simulateResponse([{ role: 'user', content: 'Can you help me with this?' }]);
    expect(r.content.length).toBeGreaterThan(0);
  });

  test('responds to search queries', () => {
    const r = simulateResponse([{ role: 'user', content: 'search for information about AI' }]);
    expect(r.simulated).toBe(true);
  });

  test('responds to calculations', () => {
    const r = simulateResponse([{ role: 'user', content: 'calculate 2 + 2' }]);
    expect(r.simulated).toBe(true);
  });

  test('responds to default/unknown content', () => {
    const r = simulateResponse([{ role: 'user', content: 'do something random' }]);
    expect(r.simulated).toBe(true);
    expect(r.content.length).toBeGreaterThan(0);
  });

  test('returns usage stats', () => {
    const r = simulateResponse([{ role: 'user', content: 'Hello' }]);
    expect(r.usage).toHaveProperty('input_tokens');
    expect(r.usage).toHaveProperty('output_tokens');
    expect(r.usage).toHaveProperty('total_tokens');
    expect(r.usage.total_tokens).toBe(r.usage.input_tokens + r.usage.output_tokens);
  });

  test('handles empty messages', () => {
    const r = simulateResponse([]);
    expect(r.simulated).toBe(true);
  });

  test('uses provided config model', () => {
    const r = simulateResponse([{ role: 'user', content: 'hi' }], { model: 'custom-v1' });
    expect(r.model).toBe('custom-v1');
  });

  test('uses default model when not provided', () => {
    const r = simulateResponse([{ role: 'user', content: 'hi' }]);
    expect(r.model).toBe('simulated-v1');
  });
});

// ==================== CALL LLM (simulated) ====================
describe('callLLM', () => {
  test('returns simulated response when no API key', async () => {
    // Ensure no API keys are set
    const origKey = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;

    const r = await callLLM([{ role: 'user', content: 'Hello' }]);
    expect(r.simulated).toBe(true);
    expect(r.content.length).toBeGreaterThan(0);

    if (origKey) process.env.DEEPSEEK_API_KEY = origKey;
  });

  test('returns simulated for simulated provider', async () => {
    const r = await callLLM([{ role: 'user', content: 'test' }], { provider: 'simulated' });
    expect(r.simulated).toBe(true);
  });

  test('handles greeting messages', async () => {
    const r = await callLLM([{ role: 'user', content: 'Hi there!' }]);
    expect(r.role).toBe('assistant');
    expect(r.simulated).toBe(true);
  });

  test('handles question messages', async () => {
    const r = await callLLM([{ role: 'user', content: 'How does this work?' }]);
    expect(r.simulated).toBe(true);
  });

  test('returns valid usage data', async () => {
    const r = await callLLM([{ role: 'user', content: 'Hello world' }]);
    expect(r.usage.total_tokens).toBeGreaterThan(0);
  });

  test('works with system messages', async () => {
    const r = await callLLM([
      { role: 'system', content: 'You are a helpful assistant' },
      { role: 'user', content: 'Hello' },
    ]);
    expect(r.simulated).toBe(true);
    expect(r.content.length).toBeGreaterThan(0);
  });

  test('works with empty config', async () => {
    const r = await callLLM([{ role: 'user', content: 'test' }], {});
    expect(r.simulated).toBe(true);
  });

  test('works with custom model config', async () => {
    const r = await callLLM([{ role: 'user', content: 'test' }], { model: 'deepseek-v4-flash' });
    // No API key set, so should fall back to simulated
    expect(r.simulated).toBe(true);
  });

  test('handles multi-turn conversation', async () => {
    const r = await callLLM([
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi! How can I help?' },
      { role: 'user', content: 'What is 2+2?' },
    ]);
    expect(r.simulated).toBe(true);
  });
});
