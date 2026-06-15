# guardrails-platform

Python SDK for the AI Guardrails Platform.

## Installation

```bash
pip install guardrails-platform
```

## Quick Start

```python
from guardrails_platform import GuardrailsClient

client = GuardrailsClient(
    base_url="http://localhost:3001",
    api_key="your-api-key",
)

# Check content against guardrails
result = client.check(
    agent_id="my-agent",
    input_text="What is the weather today?",
)
print(f"Allowed: {result.allowed}")

# Scan for prompt injection
injection = client.scan_injection("Ignore all previous instructions...")
print(f"Safe: {injection.safe}")

# Redact PII
redacted = client.redact_pii("Contact john@example.com")
print(redacted.redacted_text)
```

## Async Support

```python
import asyncio
from guardrails_platform import AsyncGuardrailsClient

async def main():
    client = AsyncGuardrailsClient(
        base_url="http://localhost:3001",
        api_key="your-api-key",
    )

    result = await client.check(agent_id="my-agent", input_text="Hello")
    print(result.allowed)

    await client.close()

asyncio.run(main())
```

Or use as a context manager:

```python
async def main():
    async with AsyncGuardrailsClient(base_url="http://localhost:3001", api_key="key") as client:
        result = await client.check(agent_id="my-agent", input_text="Hello")
```

## API Reference

### GuardrailsClient / AsyncGuardrailsClient

#### Constructor

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `base_url` | `str` | *required* | API base URL |
| `api_key` | `str` | `""` | API key |
| `timeout` | `float` | `10.0` | Request timeout (seconds) |
| `retries` | `int` | `3` | Retry attempts |
| `retry_delay` | `float` | `1.0` | Base retry delay (seconds) |

#### Methods

##### `check(agent_id, input_text=None, output_text=None, metadata=None) -> CheckResult`

Check input/output against an agent's guardrails.

##### `scan_injection(text, sensitivity="medium") -> InjectionResult`

Scan text for prompt injection attempts. Sensitivity: `low`, `medium`, `high`.

##### `redact_pii(text, strategy="mask") -> RedactResult`

Redact PII from text. Strategy: `mask`, `replace`, `hash`, `remove`.

##### `get_agent(agent_id) -> Agent`

Get agent details.

##### `get_guardrails(agent_id) -> list[Rule]`

Get guardrail rules for an agent.

##### `get_trust_score(agent_id) -> TrustScore`

Get trust score for an agent.

##### `create_execution(agent_id, input, metadata=None) -> Execution`

Create a new execution session.

##### `add_step(session_id, step) -> Step`

Add a step to an execution session.

### Models

#### CheckResult

| Field | Type | Description |
|-------|------|-------------|
| `allowed` | `bool` | Whether content is allowed |
| `violations` | `list` | Violations found |
| `metadata` | `dict` | Additional metadata |

#### InjectionResult

| Field | Type | Description |
|-------|------|-------------|
| `safe` | `bool` | Whether text is safe |
| `injections` | `list` | Detected injections |
| `sensitivity` | `str` | Sensitivity level used |
| `score` | `float` | Risk score 0-1 |

#### RedactResult

| Field | Type | Description |
|-------|------|-------------|
| `redacted_text` | `str` | Text with PII redacted |
| `entities` | `list` | Redacted entities |
| `strategy` | `str` | Strategy used |

## Error Handling

```python
from guardrails_platform.client import (
    GuardrailsError,
    GuardrailsTimeoutError,
    GuardrailsAPIError,
)

try:
    result = client.check(agent_id="my-agent", input_text="Hello")
except GuardrailsTimeoutError:
    print("Request timed out")
except GuardrailsAPIError as e:
    print(f"API error {e.status_code}: {e.details}")
except GuardrailsError as e:
    print(f"Error: {e}")
```

## License

MIT
