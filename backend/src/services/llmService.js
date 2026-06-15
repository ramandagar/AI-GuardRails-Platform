const https = require('https');
const http = require('http');
const logger = require('../utils/logger');
const config = require('../config');

const PROVIDERS = {
  deepseek: {
    name: 'DeepSeek',
    models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
    baseUrl: 'https://api.deepseek.com/v1',
  },
  openai: {
    name: 'OpenAI',
    models: ['gpt-4', 'gpt-4-turbo', 'gpt-3.5-turbo'],
    baseUrl: 'https://api.openai.com/v1',
  },
  anthropic: {
    name: 'Anthropic',
    models: ['claude-opus-4-7', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
    baseUrl: 'https://api.anthropic.com/v1',
  },
  ollama: {
    name: 'Ollama (Local)',
    models: ['llama3', 'mistral', 'codellama'],
    baseUrl: 'http://localhost:11434/api',
  },
  simulated: {
    name: 'Simulated',
    models: ['mock-v1'],
    baseUrl: null,
  },
};

// Cost per 1000 tokens (input/output)
const COST_TABLE = {
  'deepseek-v4-flash': { input: 0.0001 / 1000, output: 0.0002 / 1000 },
  'deepseek-v4-pro': { input: 0.001 / 1000, output: 0.002 / 1000 },
  'gpt-4': { input: 0.03 / 1000, output: 0.06 / 1000 },
  'gpt-4-turbo': { input: 0.01 / 1000, output: 0.03 / 1000 },
  'gpt-3.5-turbo': { input: 0.0005 / 1000, output: 0.0015 / 1000 },
  'claude-opus-4-7': { input: 0.015 / 1000, output: 0.075 / 1000 },
  'claude-sonnet-4-6': { input: 0.003 / 1000, output: 0.015 / 1000 },
  'claude-haiku-4-5': { input: 0.0008 / 1000, output: 0.004 / 1000 },
};

// Retry configuration
const RETRY_CONFIG = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  retryableStatusCodes: [429, 500, 502, 503, 504],
};

// Request timeout configuration
const TIMEOUT_CONFIG = {
  defaultMs: 60000,
  streamingMs: 120000,
};

function getProviders() { return PROVIDERS; }
function getProvider(name) { return PROVIDERS[name] || null; }

function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

function estimateCost(model, inputTokens, outputTokens) {
  const c = COST_TABLE[model] || { input: 0.001 / 1000, output: 0.002 / 1000 };
  return (inputTokens * c.input + outputTokens * c.output);
}

// Resolve which provider owns a model
function resolveProvider(model) {
  for (const [key, prov] of Object.entries(PROVIDERS)) {
    if (prov.models.includes(model)) return key;
  }
  // Default to deepseek for deepseek-* models
  if (model && model.startsWith('deepseek')) return 'deepseek';
  return 'simulated';
}

// Get API key for a provider
function getApiKey(provider) {
  const envKeys = {
    deepseek: process.env.DEEPSEEK_API_KEY,
    openai: process.env.OPENAI_API_KEY,
    anthropic: process.env.ANTHROPIC_API_KEY,
  };
  return envKeys[provider] || null;
}

/**
 * Classify an error for retry and monitoring purposes.
 * @param {number} statusCode
 * @param {string} body
 * @returns {{ type: string, retryable: boolean, message: string }}
 */
function classifyError(statusCode, body = '') {
  if (statusCode === 429) {
    // Check for retry-after header hint
    const retryAfterMatch = body.match(/retry[_-]?after[:\s]+(\d+)/i);
    const retryAfter = retryAfterMatch ? parseInt(retryAfterMatch[1], 10) : null;
    return {
      type: 'rate_limit',
      retryable: true,
      message: `Rate limited${retryAfter ? ` (retry after ${retryAfter}s)` : ''}`,
      retryAfterSeconds: retryAfter,
    };
  }
  if (statusCode === 401 || statusCode === 403) {
    return {
      type: 'auth',
      retryable: false,
      message: `Authentication/authorization error (${statusCode})`,
    };
  }
  if (statusCode === 400) {
    return {
      type: 'bad_request',
      retryable: false,
      message: `Bad request: ${body.slice(0, 200)}`,
    };
  }
  if (statusCode === 404) {
    return {
      type: 'not_found',
      retryable: false,
      message: 'Resource not found (check model name)',
    };
  }
  if (statusCode >= 500) {
    return {
      type: 'server_error',
      retryable: true,
      message: `Server error (${statusCode})`,
    };
  }
  return {
    type: 'unknown',
    retryable: false,
    message: `Unexpected error (${statusCode}): ${body.slice(0, 200)}`,
  };
}

/**
 * Calculate delay for exponential backoff with jitter.
 * @param {number} attempt - Current attempt (0-indexed)
 * @param {number} [retryAfterSeconds] - Server-suggested retry delay
 * @returns {number} Delay in milliseconds
 */
function getBackoffDelay(attempt, retryAfterSeconds = null) {
  if (retryAfterSeconds) {
    return Math.min(retryAfterSeconds * 1000, RETRY_CONFIG.maxDelayMs);
  }
  const exponential = RETRY_CONFIG.baseDelayMs * Math.pow(2, attempt);
  const jitter = Math.random() * 0.3 * exponential; // 0-30% jitter
  return Math.min(exponential + jitter, RETRY_CONFIG.maxDelayMs);
}

/**
 * Sleep for a given number of milliseconds.
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Make HTTP request to OpenAI-compatible API with retry logic.
 */
async function httpRequestWithRetry(url, options, body) {
  let lastError;

  for (let attempt = 0; attempt <= RETRY_CONFIG.maxRetries; attempt++) {
    try {
      if (attempt > 0) {
        const delay = getBackoffDelay(attempt - 1);
        logger.info(`Retry attempt ${attempt}/${RETRY_CONFIG.maxRetries} after ${Math.round(delay)}ms`);
        await sleep(delay);
      }

      const result = await httpRequest(url, options, body);
      return result;
    } catch (err) {
      lastError = err;

      // Check if error is retryable
      if (err.statusCode && RETRY_CONFIG.retryableStatusCodes.includes(err.statusCode)) {
        const classification = classifyError(err.statusCode, err.body || '');
        if (classification.retryable && attempt < RETRY_CONFIG.maxRetries) {
          const delay = classification.retryAfterSeconds
            ? getBackoffDelay(attempt, classification.retryAfterSeconds)
            : getBackoffDelay(attempt);
          logger.warn(`${classification.message} - retrying in ${Math.round(delay)}ms (attempt ${attempt + 1}/${RETRY_CONFIG.maxRetries})`);
          await sleep(delay);
          continue;
        }
      }

      // Non-retryable or max retries exceeded
      throw err;
    }
  }

  throw lastError;
}

/**
 * Core HTTP request function.
 * Attaches statusCode and body to errors for classification.
 */
function httpRequest(url, options, body) {
  const timeout = options.timeout || TIMEOUT_CONFIG.defaultMs;

  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.request(parsed, {
      method: options.method || 'POST',
      headers: options.headers || {},
      timeout,
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(JSON.parse(data)); } catch { resolve({ raw: data }); }
        } else {
          const classification = classifyError(res.statusCode, data);
          const err = new Error(classification.message);
          err.statusCode = res.statusCode;
          err.body = data;
          err.classification = classification;
          reject(err);
        }
      });
    });
    req.on('error', (e) => {
      e.type = 'network';
      reject(e);
    });
    req.on('timeout', () => {
      req.destroy();
      const err = new Error(`Request timeout after ${timeout}ms`);
      err.type = 'timeout';
      reject(err);
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

/**
 * Make a streaming HTTP request to OpenAI-compatible API.
 * Yields parsed SSE chunks via the onChunk callback.
 *
 * @param {string} url
 * @param {Object} options
 * @param {Object} body
 * @param {Function} onChunk - Called with each parsed chunk { choices, usage?, ... }
 * @returns {Promise<{ fullContent: string, usage: Object|null, chunkCount: number }>}
 */
function streamRequest(url, options, body, onChunk) {
  const timeout = options.timeout || TIMEOUT_CONFIG.streamingMs;

  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.request(parsed, {
      method: options.method || 'POST',
      headers: options.headers || {},
      timeout,
    }, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        let errData = '';
        res.on('data', (c) => { errData += c; });
        res.on('end', () => {
          const classification = classifyError(res.statusCode, errData);
          const err = new Error(classification.message);
          err.statusCode = res.statusCode;
          err.body = errData;
          err.classification = classification;
          reject(err);
        });
        return;
      }

      let buffer = '';
      let fullContent = '';
      let usage = null;
      let chunkCount = 0;

      res.on('data', (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete line

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed === 'data: [DONE]') continue;
          if (!trimmed.startsWith('data: ')) continue;

          try {
            const parsed = JSON.parse(trimmed.slice(6));
            chunkCount++;

            // Accumulate content
            const delta = parsed.choices?.[0]?.delta;
            if (delta?.content) {
              fullContent += delta.content;
            }

            // Capture final usage if present
            if (parsed.usage) {
              usage = parsed.usage;
            }

            // Call the callback for real-time streaming
            if (onChunk) {
              onChunk(parsed);
            }
          } catch {
            // Skip malformed chunks
          }
        }
      });

      res.on('end', () => {
        // Process remaining buffer
        if (buffer.trim().startsWith('data: ') && buffer.trim() !== 'data: [DONE]') {
          try {
            const parsed = JSON.parse(buffer.trim().slice(6));
            chunkCount++;
            const delta = parsed.choices?.[0]?.delta;
            if (delta?.content) fullContent += delta.content;
            if (parsed.usage) usage = parsed.usage;
            if (onChunk) onChunk(parsed);
          } catch {}
        }

        resolve({ fullContent, usage, chunkCount });
      });
    });

    req.on('error', (e) => {
      e.type = 'network';
      reject(e);
    });
    req.on('timeout', () => {
      req.destroy();
      const err = new Error(`Stream timeout after ${timeout}ms`);
      err.type = 'timeout';
      reject(err);
    });

    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// Simulated response for when no API key is configured
const SIMULATED_RESPONSES = {
  greeting: ['Hello! How can I help you today?', 'Hi there! What can I do for you?'],
  question: ['That\'s a great question. Based on my analysis, I can provide some insights on this topic.'],
  help: ['I\'d be happy to help you with that! Let me look into it.'],
  search: ['Based on my search, I found relevant information about your query.'],
  calculation: ['The result of the calculation is as follows. Let me break it down.'],
  default: ['I understand your request. Let me process that for you. Here\'s what I can tell you.'],
};

function simulateResponse(messages, config = {}) {
  const lastMsg = messages[messages.length - 1]?.content || '';
  const lower = lastMsg.toLowerCase();
  let category = 'default';
  if (/^(hi|hello|hey)/i.test(lower)) category = 'greeting';
  else if (/\?$/.test(lower) || /^(what|how|why|when|where|who)/i.test(lower)) category = 'question';
  else if (/help|assist/i.test(lower)) category = 'help';
  else if (/search|find/i.test(lower)) category = 'search';
  else if (/calculate|compute|\d+\s*[\+\-\*\/]/i.test(lower)) category = 'calculation';

  const responses = SIMULATED_RESPONSES[category];
  const content = responses[Math.floor(Math.random() * responses.length)];
  const inputTokens = estimateTokens(lastMsg);
  const outputTokens = estimateTokens(content);

  return {
    content,
    role: 'assistant',
    model: config.model || 'simulated-v1',
    usage: { input_tokens: inputTokens, output_tokens: outputTokens, total_tokens: inputTokens + outputTokens },
    finish_reason: 'stop',
    simulated: true,
    provider: 'simulated',
  };
}

/**
 * Call an LLM with the given messages.
 * Supports DeepSeek, OpenAI, and any OpenAI-compatible API.
 * Includes retry logic with exponential backoff.
 *
 * @param {Array} messages - [{role: 'system'|'user'|'assistant', content: '...'}]
 * @param {Object} config - { model, temperature, max_tokens, apiKey, provider, timeout }
 * @returns {Object} - { content, role, model, usage, finish_reason, simulated?, provider, error? }
 */
async function callLLM(messages, config = {}) {
  const model = config.model || 'deepseek-v4-flash';
  const provider = config.provider || resolveProvider(model);
  const apiKey = config.apiKey || getApiKey(provider);

  // Fall back to simulated if no API key
  if (!apiKey || provider === 'simulated') {
    logger.info(`No API key for ${provider}, using simulated response`);
    return simulateResponse(messages, config);
  }

  const prov = PROVIDERS[provider];
  if (!prov || !prov.baseUrl) {
    logger.warn(`Provider ${provider} has no base URL, using simulated`);
    return simulateResponse(messages, config);
  }

  const url = `${prov.baseUrl}/chat/completions`;
  const body = {
    model,
    messages,
    temperature: config.temperature ?? 0.7,
    max_tokens: config.max_tokens || 4096,
    stream: false,
  };

  logger.info(`Calling ${provider}/${model} with ${messages.length} messages`);

  try {
    const response = await httpRequestWithRetry(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      timeout: config.timeout || TIMEOUT_CONFIG.defaultMs,
    }, body);

    const choice = response.choices?.[0];
    const usage = response.usage || {};
    const inputTokens = usage.prompt_tokens || estimateTokens(messages.map(m => m.content).join(' '));
    const outputTokens = usage.completion_tokens || estimateTokens(choice?.message?.content || '');
    const cost = estimateCost(model, inputTokens, outputTokens);

    const result = {
      content: choice?.message?.content || '',
      role: 'assistant',
      model: response.model || model,
      usage: {
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        total_tokens: inputTokens + outputTokens,
      },
      finish_reason: choice?.finish_reason || 'stop',
      cost_usd: cost,
      provider,
      simulated: false,
    };

    logger.info(`${provider}/${model} responded: ${outputTokens} tokens, $${cost.toFixed(6)}`);

    // Record cost tracking (async, don't block response)
    try {
      const { recordUsage } = require('./costService');
      recordUsage(
        config.agentId || null,
        config.userId || null,
        provider,
        model,
        inputTokens,
        outputTokens,
        cost,
        config.sessionId || null
      );
    } catch (e) {
      logger.warn('Failed to record cost usage:', e.message);
    }

    return result;
  } catch (err) {
    const classification = err.classification || { type: 'unknown', retryable: false };
    logger.error(`LLM call failed (${provider}/${model}): [${classification.type}] ${err.message}`);

    // For auth errors, don't silently fall back - surface the error
    if (classification.type === 'auth') {
      return {
        content: '',
        role: 'assistant',
        model,
        usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
        finish_reason: 'error',
        error: `Authentication failed for ${provider}: ${err.message}`,
        errorType: 'auth',
        provider,
        simulated: false,
      };
    }

    // For other errors, fall back to simulated
    logger.info('Falling back to simulated response');
    return simulateResponse(messages, { ...config, model: 'simulated-fallback' });
  }
}

/**
 * Call an LLM with streaming support.
 * Calls onChunk for each streamed token, returns the full response.
 *
 * @param {Array} messages
 * @param {Object} config - { model, temperature, max_tokens, apiKey, provider, onChunk }
 * @returns {Promise<Object>} - Same shape as callLLM but with streaming
 */
async function callLLMStream(messages, config = {}) {
  const model = config.model || 'deepseek-v4-flash';
  const provider = config.provider || resolveProvider(model);
  const apiKey = config.apiKey || getApiKey(provider);

  // Fall back to simulated if no API key
  if (!apiKey || provider === 'simulated') {
    logger.info(`No API key for ${provider}, using simulated stream response`);
    const simResult = simulateResponse(messages, config);
    // Simulate streaming by calling onChunk once
    if (config.onChunk) {
      config.onChunk({ choices: [{ delta: { content: simResult.content } }] });
    }
    return simResult;
  }

  const prov = PROVIDERS[provider];
  if (!prov || !prov.baseUrl) {
    logger.warn(`Provider ${provider} has no base URL, using simulated stream`);
    const simResult = simulateResponse(messages, config);
    if (config.onChunk) {
      config.onChunk({ choices: [{ delta: { content: simResult.content } }] });
    }
    return simResult;
  }

  const url = `${prov.baseUrl}/chat/completions`;
  const body = {
    model,
    messages,
    temperature: config.temperature ?? 0.7,
    max_tokens: config.max_tokens || 4096,
    stream: true,
  };

  logger.info(`Streaming ${provider}/${model} with ${messages.length} messages`);

  try {
    // Note: streaming doesn't use retry since partial responses can't be replayed
    const { fullContent, usage: streamUsage, chunkCount } = await streamRequest(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      timeout: config.timeout || TIMEOUT_CONFIG.streamingMs,
    }, body, config.onChunk);

    const inputTokens = streamUsage?.prompt_tokens || estimateTokens(messages.map(m => m.content).join(' '));
    const outputTokens = streamUsage?.completion_tokens || estimateTokens(fullContent);
    const cost = estimateCost(model, inputTokens, outputTokens);

    const result = {
      content: fullContent,
      role: 'assistant',
      model,
      usage: {
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        total_tokens: inputTokens + outputTokens,
      },
      finish_reason: 'stop',
      cost_usd: cost,
      provider,
      simulated: false,
      streamed: true,
      chunkCount,
    };

    logger.info(`${provider}/${model} stream completed: ${outputTokens} tokens, ${chunkCount} chunks, $${cost.toFixed(6)}`);

    // Record cost tracking
    try {
      const { recordUsage } = require('./costService');
      recordUsage(
        config.agentId || null,
        config.userId || null,
        provider,
        model,
        inputTokens,
        outputTokens,
        cost,
        config.sessionId || null
      );
    } catch (e) {
      logger.warn('Failed to record cost usage:', e.message);
    }

    return result;
  } catch (err) {
    const classification = err.classification || { type: 'unknown', retryable: false };
    logger.error(`LLM stream failed (${provider}/${model}): [${classification.type}] ${err.message}`);

    if (classification.type === 'auth') {
      return {
        content: '',
        role: 'assistant',
        model,
        usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
        finish_reason: 'error',
        error: `Authentication failed for ${provider}: ${err.message}`,
        errorType: 'auth',
        provider,
        simulated: false,
      };
    }

    logger.info('Falling back to simulated response');
    return simulateResponse(messages, { ...config, model: 'simulated-fallback' });
  }
}

/**
 * Route a task to the best model.
 */
function routeModel(task, agentConfig) {
  if (agentConfig?.model) return agentConfig.model;
  const routing = {
    coding: 'deepseek-v4-pro',
    analysis: 'deepseek-v4-pro',
    creative: 'deepseek-v4-flash',
    simple: 'deepseek-v4-flash',
    fast: 'deepseek-v4-flash',
  };
  return routing[task] || 'deepseek-v4-flash';
}

module.exports = {
  getProviders,
  getProvider,
  estimateTokens,
  estimateCost,
  callLLM,
  callLLMStream,
  simulateResponse,
  routeModel,
  resolveProvider,
  classifyError,
  PROVIDERS,
  COST_TABLE,
  RETRY_CONFIG,
  TIMEOUT_CONFIG,
};
