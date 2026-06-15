# guardrails-crewai

CrewAI integration for the AI Guardrails Platform.

## Installation

```bash
pip install guardrails-crewai
```

For CrewAI support:

```bash
pip install guardrails-crewai[crewai]
```

## Quick Start

### GuardrailsTool

Use as a standalone CrewAI tool:

```python
from integrations.crewai.index import GuardrailsTool

tool = GuardrailsTool(
    api_url="http://localhost:3001",
    api_key="your-api-key",
    agent_id="my-agent",
)

# Check text
result = tool._run("Is this text safe?")
print(result)  # JSON with allowed/violations
```

### Agent Wrapper

Wrap any CrewAI agent with guardrails:

```python
from crewai import Agent
from integrations.crewai.index import GuardrailsAgentWrapper

agent = Agent(
    role="Writer",
    goal="Write content",
    backstory="A professional writer",
)

safe_agent = GuardrailsAgentWrapper(
    agent=agent,
    api_url="http://localhost:3001",
    api_key="your-api-key",
    agent_id="writer-agent",
)
```

### Function Decorator

Decorate any function with guardrail checks:

```python
from integrations.crewai.guardrails_middleware import guardrails_check

@guardrails_check(
    agent_id="my-agent",
    api_url="http://localhost:3001",
    api_key="your-api-key",
)
def process_message(message: str) -> str:
    return f"Processed: {message}"

# Async support
@guardrails_check(agent_id="my-agent")
async def async_process(message: str) -> str:
    return f"Processed: {message}"
```

## Configuration

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `api_url` | `str` | `"http://localhost:3001"` | Guardrails API base URL |
| `api_key` | `str` | `""` | API key for authentication |
| `agent_id` | `str` | *required* | Agent identifier |
| `block_on_violation` | `bool` | `True` | Raise error on violations |
| `timeout` | `float` | `10.0` | Request timeout in seconds |

## Error Handling

```python
from integrations.crewai.index import GuardrailsViolationError

try:
    result = tool._run("potentially harmful text")
except GuardrailsViolationError as e:
    print(f"Blocked: {e.violations}")
```

## License

MIT
