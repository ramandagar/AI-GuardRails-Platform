#!/usr/bin/env node

/**
 * DeepSeek API Integration Test Script
 * 
 * Tests:
 *  - Chat completions with deepseek-v4-flash and deepseek-v4-pro
 *  - Streaming responses
 *  - Response format validation
 *  - Latency and token usage reporting
 */

const https = require('https');

const API_KEY = process.env.DEEPSEEK_API_KEY || 'sk-7fa30b43c50546cda9235478b886095b';
const BASE_URL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1';
const MODELS = ['deepseek-v4-flash', 'deepseek-v4-pro'];

const COLORS = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
};

function log(color, prefix, msg) {
  console.log(`${color}${prefix}${COLORS.reset} ${msg}`);
}

function httpRequest(url, options, body) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = https.request(parsed, {
      method: options.method || 'POST',
      headers: options.headers || {},
      timeout: 30000,
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, headers: res.headers, body: data });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout (30s)')); });
    if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

function streamRequest(url, options, body) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = https.request(parsed, {
      method: options.method || 'POST',
      headers: options.headers || {},
      timeout: 60000,
    }, (res) => {
      let buffer = '';
      const chunks = [];
      res.on('data', (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete line in buffer
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ') && trimmed !== 'data: [DONE]') {
            try {
              const parsed = JSON.parse(trimmed.slice(6));
              chunks.push(parsed);
            } catch {}
          }
        }
      });
      res.on('end', () => {
        // Process any remaining buffer
        if (buffer.trim().startsWith('data: ') && buffer.trim() !== 'data: [DONE]') {
          try {
            const parsed = JSON.parse(buffer.trim().slice(6));
            chunks.push(parsed);
          } catch {}
        }
        resolve({ statusCode: res.statusCode, chunks, rawCount: chunks.length });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Stream timeout (60s)')); });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function testChatCompletion(model) {
  log(COLORS.cyan, '  [TEST]', `Chat completion with ${model}...`);
  
  const url = `${BASE_URL}/chat/completions`;
  const body = {
    model,
    messages: [
      { role: 'system', content: 'You are a helpful assistant. Reply concisely.' },
      { role: 'user', content: 'What is 2 + 2? Reply with just the number.' }
    ],
    temperature: 0,
    max_tokens: 50,
    stream: false,
  };

  const startTime = Date.now();
  
  try {
    const res = await httpRequest(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
    }, body);

    const latency = Date.now() - startTime;

    // Check HTTP status
    if (res.statusCode !== 200) {
      log(COLORS.red, '  [FAIL]', `HTTP ${res.statusCode}: ${res.body.slice(0, 200)}`);
      return { model, success: false, latency, error: `HTTP ${res.statusCode}` };
    }

    let data;
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      log(COLORS.red, '  [FAIL]', `Invalid JSON response: ${res.body.slice(0, 100)}`);
      return { model, success: false, latency, error: 'Invalid JSON' };
    }

    // Validate response format
    const choice = data.choices?.[0];
    const usage = data.usage || {};
    const content = choice?.message?.content || '';

    const checks = {
      hasId: !!data.id,
      hasModel: !!data.model,
      hasChoices: Array.isArray(data.choices) && data.choices.length > 0,
      hasContent: !!content,
      hasRole: choice?.message?.role === 'assistant',
      hasUsage: !!usage.prompt_tokens && !!usage.completion_tokens,
    };

    const allPassed = Object.values(checks).every(Boolean);
    
    for (const [check, passed] of Object.entries(checks)) {
      log(passed ? COLORS.green : COLORS.red, passed ? '  [PASS]' : '  [FAIL]', check);
    }

    if (allPassed) {
      log(COLORS.green, '  [OK]', `Response: "${content.trim()}"`);
      log(COLORS.dim, '  [INFO]', `Tokens: ${usage.prompt_tokens} in + ${usage.completion_tokens} out = ${usage.total_tokens} total`);
      log(COLORS.dim, '  [INFO]', `Latency: ${latency}ms | Model returned: ${data.model}`);
    }

    return { model, success: allPassed, latency, usage, content: content.trim() };
  } catch (err) {
    const latency = Date.now() - startTime;
    log(COLORS.red, '  [FAIL]', `Error: ${err.message}`);
    return { model, success: false, latency, error: err.message };
  }
}

async function testStreaming(model) {
  log(COLORS.cyan, '  [TEST]', `Streaming with ${model}...`);

  const url = `${BASE_URL}/chat/completions`;
  const body = {
    model,
    messages: [
      { role: 'user', content: 'Count from 1 to 5, one number per line.' }
    ],
    temperature: 0,
    max_tokens: 100,
    stream: true,
  };

  const startTime = Date.now();

  try {
    const res = await streamRequest(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
    }, body);

    const latency = Date.now() - startTime;

    if (res.statusCode !== 200) {
      log(COLORS.red, '  [FAIL]', `HTTP ${res.statusCode}`);
      return { model, success: false, latency, error: `HTTP ${res.statusCode}` };
    }

    const hasChunks = res.rawCount > 0;
    let hasContent = false;
    let fullContent = '';
    let hasUsage = false;

    for (const chunk of res.chunks) {
      const delta = chunk.choices?.[0]?.delta;
      if (delta?.content) {
        hasContent = true;
        fullContent += delta.content;
      }
      if (chunk.usage) hasUsage = true;
    }

    const checks = {
      hasChunks,
      hasContent,
    };

    const allPassed = Object.values(checks).every(Boolean);

    for (const [check, passed] of Object.entries(checks)) {
      log(passed ? COLORS.green : COLORS.red, passed ? '  [PASS]' : '  [FAIL]', check);
    }

    if (allPassed) {
      log(COLORS.green, '  [OK]', `Streamed ${res.rawCount} chunks`);
      log(COLORS.dim, '  [INFO]', `Full response: "${fullContent.trim().slice(0, 100)}"`);
      log(COLORS.dim, '  [INFO]', `Latency: ${latency}ms`);
    }

    return { model, success: allPassed, latency, chunks: res.rawCount, content: fullContent.trim() };
  } catch (err) {
    const latency = Date.now() - startTime;
    log(COLORS.red, '  [FAIL]', `Stream error: ${err.message}`);
    return { model, success: false, latency, error: err.message };
  }
}

async function main() {
  console.log('');
  console.log(`${COLORS.bold}========================================${COLORS.reset}`);
  console.log(`${COLORS.bold}  DeepSeek API Integration Test${COLORS.reset}`);
  console.log(`${COLORS.bold}========================================${COLORS.reset}`);
  console.log(`${COLORS.dim}  Base URL: ${BASE_URL}${COLORS.reset}`);
  console.log(`${COLORS.dim}  API Key:  ${API_KEY.slice(0, 8)}...${API_KEY.slice(-4)}${COLORS.reset}`);
  console.log(`${COLORS.dim}  Models:   ${MODELS.join(', ')}${COLORS.reset}`);
  console.log('');

  const results = [];

  // Test 1: Chat completions (non-streaming) for each model
  console.log(`${COLORS.bold}--- Test 1: Chat Completions (Non-Streaming) ---${COLORS.reset}`);
  for (const model of MODELS) {
    const result = await testChatCompletion(model);
    results.push({ test: 'chat', ...result });
    console.log('');
  }

  // Test 2: Streaming for each model
  console.log(`${COLORS.bold}--- Test 2: Streaming ---${COLORS.reset}`);
  for (const model of MODELS) {
    const result = await testStreaming(model);
    results.push({ test: 'stream', ...result });
    console.log('');
  }

  // Summary
  console.log(`${COLORS.bold}========================================${COLORS.reset}`);
  console.log(`${COLORS.bold}  Summary${COLORS.reset}`);
  console.log(`${COLORS.bold}========================================${COLORS.reset}`);

  const passed = results.filter(r => r.success).length;
  const total = results.length;

  for (const r of results) {
    const status = r.success ? `${COLORS.green}PASS${COLORS.reset}` : `${COLORS.red}FAIL${COLORS.reset}`;
    const latency = r.latency ? `${r.latency}ms` : 'N/A';
    const tokens = r.usage ? `${r.usage.total_tokens} tokens` : '';
    console.log(`  [${status}] ${r.test} ${r.model}: ${latency} ${tokens}${r.error ? ` (${r.error})` : ''}`);
  }

  console.log('');
  if (passed === total) {
    log(COLORS.green, '  [DONE]', `All ${total}/${total} tests passed!`);
  } else {
    log(COLORS.yellow, '  [DONE]', `${passed}/${total} tests passed`);
  }

  console.log('');
  process.exit(passed === total ? 0 : 1);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
