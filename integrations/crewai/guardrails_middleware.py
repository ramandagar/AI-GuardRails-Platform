"""
Decorators and middleware for CrewAI guardrails integration.

Provides function-level guardrail checks that work with both sync and async functions.
"""

from __future__ import annotations

import asyncio
import functools
import json
from typing import Any, Callable, Optional, TypeVar

from guardrails_platform.client import AsyncGuardrailsClient, GuardrailsClient
from guardrails_platform.models import CheckResult

F = TypeVar("F", bound=Callable[..., Any])


class GuardrailsViolationError(Exception):
    """Raised when a guardrail check detects a violation."""

    def __init__(self, message: str, violations: list[dict[str, Any]] | None = None) -> None:
        super().__init__(message)
        self.violations = violations or []


def guardrails_check(
    agent_id: str,
    api_url: str = "http://localhost:3001",
    api_key: str = "",
    check_input: bool = True,
    check_output: bool = True,
    block_on_violation: bool = True,
    timeout: float = 10.0,
    extract_input: Optional[Callable[..., str]] = None,
    extract_output: Optional[Callable[..., str]] = None,
    on_violation: Optional[Callable[[dict[str, Any]], None]] = None,
) -> Callable[[F], F]:
    """
    Decorator that wraps a function with guardrails checks.

    Works with both sync and async functions. Checks function input and/or output
    against the AI Guardrails Platform API.

    Args:
        agent_id: Agent identifier for guardrail checks.
        api_url: Base URL of the guardrails API.
        api_key: API key for authentication.
        check_input: Whether to check function arguments.
        check_output: Whether to check function return value.
        block_on_violation: Whether to raise on violations (default: True).
        timeout: Request timeout in seconds.
        extract_input: Function to extract checkable text from args/kwargs.
            Default: converts first positional arg to string.
        extract_output: Function to extract checkable text from return value.
            Default: converts return value to string.
        on_violation: Optional callback invoked on violation.

    Returns:
        Decorated function.

    Raises:
        GuardrailsViolationError: If block_on_violation is True and violations found.

    Example::

        from integrations.crewai.guardrails_middleware import guardrails_check

        @guardrails_check(
            agent_id="my-agent",
            api_url="http://localhost:3001",
            api_key="your-api-key",
        )
        def process_message(message: str) -> str:
            return f"Processed: {message}"

        # Async functions work too
        @guardrails_check(agent_id="my-agent")
        async def async_process(message: str) -> str:
            return f"Processed: {message}"
    """

    def _default_extract_input(*args: Any, **kwargs: Any) -> str:
        if args:
            return str(args[0])
        if kwargs:
            first_val = next(iter(kwargs.values()))
            return str(first_val)
        return ""

    def _default_extract_output(result: Any) -> str:
        if isinstance(result, str):
            return result
        return json.dumps(result) if result is not None else ""

    _extract_input = extract_input or _default_extract_input
    _extract_output = extract_output or _default_extract_output

    def _check_violations(result: CheckResult, context: str) -> None:
        if not result.allowed:
            violation_info = {
                "context": context,
                "violations": result.violations or [],
                "metadata": result.metadata or {},
            }
            if on_violation:
                on_violation(violation_info)
            if block_on_violation:
                msgs = ", ".join(
                    v.get("message", v.get("rule", "unknown"))
                    for v in (result.violations or [])
                )
                raise GuardrailsViolationError(
                    f"Guardrail violation ({context}): {msgs}",
                    violations=result.violations or [],
                )

    def decorator_sync(func: F) -> F:
        @functools.wraps(func)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            client = GuardrailsClient(
                base_url=api_url, api_key=api_key, timeout=timeout
            )

            if check_input:
                input_text = _extract_input(*args, **kwargs)
                if input_text:
                    result = client.check(
                        agent_id=agent_id,
                        input_text=input_text,
                    )
                    _check_violations(result, "input")

            output = func(*args, **kwargs)

            if check_output:
                output_text = _extract_output(output)
                if output_text:
                    result = client.check(
                        agent_id=agent_id,
                        output_text=output_text,
                    )
                    _check_violations(result, "output")

            return output

        return wrapper  # type: ignore[return-value]

    def decorator_async(func: F) -> F:
        @functools.wraps(func)
        async def wrapper(*args: Any, **kwargs: Any) -> Any:
            client = AsyncGuardrailsClient(
                base_url=api_url, api_key=api_key, timeout=timeout
            )

            if check_input:
                input_text = _extract_input(*args, **kwargs)
                if input_text:
                    result = await client.check(
                        agent_id=agent_id,
                        input_text=input_text,
                    )
                    _check_violations(result, "input")

            output = await func(*args, **kwargs)

            if check_output:
                output_text = _extract_output(output)
                if output_text:
                    result = await client.check(
                        agent_id=agent_id,
                        output_text=output_text,
                    )
                    _check_violations(result, "output")

            return output

        return wrapper  # type: ignore[return-value]

    def decorator(func: F) -> F:
        if asyncio.iscoroutinefunction(func):
            return decorator_async(func)
        return decorator_sync(func)

    return decorator
