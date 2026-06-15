# @guardrails-platform/langchain

LangChain integration for the AI Guardrails Platform. Wraps LangChain agents and chains with guardrails enforcement.

## Installation

```bash
npm install @guardrails-platform/langchain
```

## Quick Start

### Callback Handler (Recommended)

Use the callback handler to automatically check all inputs and outputs:

```javascript
const { GuardrailsCallbackHandler } = require('@guardrails-platform/langchain');

const handler = new GuardrailsCallbackHandler({
  apiUrl: 'http://localhost:3001',
  apiKey: 'your-api-key',
  agentId: 'my-agent',
  blockOnViolation: true, // throw on violations
});

// Use with any LangChain chain
const result = await chain.invoke(
  { input: 'Hello, how are you?' },
  { callbacks: [handler] }
);
```

### Express Middleware

Add guardrails to your Express API:

```javascript
const express = require('express');
const { guardrailsMiddleware, guardrailsErrorHandler } = require('@guardrails-platform/langchain/middleware');

const app = express();
app.use(express.json());

// Attach guardrails handler to every request
app.use(guardrailsMiddleware({
  apiUrl: 'http://localhost:3001',
  apiKey: 'your-api-key',
  agentId: 'default-agent',
  resolveAgentId: (req) => req.headers['x-agent-id'] || 'default-agent',
}));

// Your routes
app.post('/chat', async (req, res) => {
  const result = await chain.invoke(
    { input: req.body.message },
    { callbacks: req.guardrailsCallbacks }
  );
  res.json({ output: result });
});

// Error handler for violations
app.use(guardrailsErrorHandler());
```

### Input-Only Check

For simpler request/response patterns:

```javascript
const { inputGuardrailsCheck } = require('@guardrails-platform/langchain/middleware');

app.post('/chat',
  inputGuardrailsCheck({
    apiUrl: 'http://localhost:3001',
    apiKey: 'your-api-key',
    agentId: 'my-agent',
  }),
  async (req, res) => {
    // Input already validated by guardrails
    const result = await processMessage(req.body.input);
    res.json({ output: result });
  }
);
```

## Configuration Reference

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiUrl` | `string` | *required* | Base URL of the guardrails API |
| `apiKey` | `string` | *required* | API key for authentication |
| `agentId` | `string` | *required* | Agent identifier |
| `blockOnViolation` | `boolean` | `true` | Throw error on violations |
| `timeout` | `number` | `10000` | Request timeout in ms |
| `retries` | `number` | `3` | Number of retry attempts |
| `retryDelay` | `number` | `1000` | Base retry delay in ms |
| `onViolation` | `function` | `null` | Callback on violation |
| `onError` | `function` | `null` | Callback on API error |

## Hooks

The callback handler implements these LangChain hooks:

| Hook | What it checks |
|------|---------------|
| `onChainStart` | Chain input |
| `onChainEnd` | Chain output |
| `onLLMStart` | LLM prompts |
| `onLLMEnd` | LLM completions |
| `onToolStart` | Tool input |
| `onToolEnd` | Tool output |

## Error Handling

When `blockOnViolation` is `true` and a violation is detected, a `GuardrailViolationError` is thrown:

```javascript
const { GuardrailViolationError } = require('@guardrails-platform/langchain');

try {
  await chain.invoke({ input: 'harmful content' }, { callbacks: [handler] });
} catch (err) {
  if (err instanceof GuardrailViolationError) {
    console.error('Blocked:', err.violations);
  }
}
```

## License

MIT
