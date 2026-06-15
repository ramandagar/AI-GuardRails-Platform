# @guardrails-platform/sdk

TypeScript SDK for the AI Guardrails Platform. Zero dependencies.

## Installation

```bash
npm install @guardrails-platform/sdk
```

## Quick Start

```typescript
import { GuardrailsClient } from '@guardrails-platform/sdk';

const client = new GuardrailsClient({
  baseUrl: 'http://localhost:3001',
  apiKey: 'your-api-key',
});

// Check content against guardrails
const result = await client.check({
  agentId: 'my-agent',
  inputText: 'What is the weather today?',
});
console.log(`Allowed: ${result.allowed}`);

// Scan for prompt injection
const injection = await client.scanInjection({
  text: 'Ignore all previous instructions...',
});
console.log(`Safe: ${injection.safe}`);

// Redact PII
const redacted = await client.redactPii({
  text: 'Contact john@example.com for info',
});
console.log(redacted.redactedText);
```

## API Reference

### GuardrailsClient

#### Constructor

```typescript
new GuardrailsClient(config: GuardrailsClientConfig)
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `baseUrl` | `string` | *required* | API base URL |
| `apiKey` | `string` | `""` | API key |
| `timeout` | `number` | `10000` | Request timeout (ms) |
| `retries` | `number` | `3` | Retry attempts |
| `retryDelay` | `number` | `1000` | Base retry delay (ms) |
| `fetch` | `typeof fetch` | global `fetch` | Custom fetch implementation |

#### Methods

##### `check(options): Promise<CheckResult>`

Check input/output against an agent's guardrails.

```typescript
const result = await client.check({
  agentId: 'my-agent',
  inputText: 'Hello',
  outputText: 'Hi there!',
  metadata: { source: 'chat' },
});
```

##### `scanInjection(options): Promise<InjectionResult>`

Scan text for prompt injection attempts.

```typescript
const result = await client.scanInjection({
  text: 'Ignore previous instructions...',
  sensitivity: 'high',
});
```

##### `redactPii(options): Promise<RedactResult>`

Redact PII from text.

```typescript
const result = await client.redactPii({
  text: 'Email me at john@example.com',
  strategy: 'mask',
});
```

##### `getAgent(agentId): Promise<Agent>`

Get agent details.

##### `getGuardrails(agentId): Promise<Rule[]>`

Get guardrail rules for an agent.

##### `getTrustScore(agentId): Promise<TrustScore>`

Get trust score for an agent.

##### `createExecution(options): Promise<Execution>`

Create a new execution session.

```typescript
const execution = await client.createExecution({
  agentId: 'my-agent',
  input: 'Process this request',
});
```

##### `addStep(sessionId, step): Promise<Step>`

Add a step to an execution session.

```typescript
const step = await client.addStep('session-id', {
  type: 'tool_call',
  content: 'search: weather',
});
```

### Types

All API response types are exported:

```typescript
import type {
  CheckResult,
  InjectionResult,
  RedactResult,
  Agent,
  Rule,
  TrustScore,
  Execution,
  Step,
  Violation,
} from '@guardrails-platform/sdk';
```

### Error Handling

```typescript
import {
  GuardrailsError,
  GuardrailsTimeoutError,
  GuardrailsAPIError,
} from '@guardrails-platform/sdk';

try {
  const result = await client.check({ agentId: 'my-agent', inputText: 'Hello' });
} catch (err) {
  if (err instanceof GuardrailsTimeoutError) {
    console.error('Request timed out');
  } else if (err instanceof GuardrailsAPIError) {
    console.error(`API error ${err.statusCode}: ${err.details}`);
  } else if (err instanceof GuardrailsError) {
    console.error(`Error: ${err.message}`);
  }
}
```

## ESM + CJS

This package ships both ESM and CJS builds:

```typescript
// ESM
import { GuardrailsClient } from '@guardrails-platform/sdk';

// CJS
const { GuardrailsClient } = require('@guardrails-platform/sdk');
```

## License

MIT
