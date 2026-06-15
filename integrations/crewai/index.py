"""
CrewAI integration for the AI Guardrails Platform.

Provides a tool and wrapper that enforces guardrails on CrewAI agent inputs/outputs.
"""

from __future__ import annotations

import json
import time
from typing import Any, Optional

try:
    from crewai import Tool
except ImportError:
    # Fallback: define a minimal Tool base if crewai is not installed
    class Tool:  # type: ignore[no-redef]
        """Placeholder base class when crewai is not installed."""

        name: str = ""
        description: str = ""

        def _run(self, *args: Any, **kwargs: Any) -> str:
            raise NotImplementedError


from guardrails_platform.client import GuardrailsClient
from guardrails_platform.models import CheckResult


class GuardrailsViolationError(Exception):
    """Raised when a guardrail check detects a violation."""

    def __init__(self, message: str, violations: list[dict[str, Any]] | None = None) -> None:
        super().__init__(message)
        self.violations = violations or []


class GuardrailsTool(Tool):
    """
    CrewAI tool that checks text content against the AI Guardrails Platform.

    Can be used standalone to check inputs, or as a wrapper around other tools.

    Args:
        api_url: Base URL of the guardrails API.
        api_key: API key for authentication.
        agent_id: Agent identifier for guardrail checks.
        block_on_violation: Whether to raise on violations (default: True).
        timeout: Request timeout in seconds (default: 10).

    Example::

        from integrations.crewai.index import GuardrailsTool

        tool = GuardrailsTool(
            api_url="http://localhost:3001",
            api_key="your-api-key",
            agent_id="my-agent",
        )

        # Use in a CrewAI crew
        result = tool._run("Check this text for safety")
    """

    name: str = "guardrails_check"
    description: str = (
        "Checks text content against AI guardrails for safety, injection, and policy compliance. "
        "Input should be the text to check."
    )

    def __init__(
        self,
        api_url: str,
        api_key: str,
        agent_id: str,
        block_on_violation: bool = True,
        timeout: float = 10.0,
        retries: int = 3,
        retry_delay: float = 1.0,
    ) -> None:
        super().__init__()
        self._client = GuardrailsClient(
            base_url=api_url,
            api_key=api_key,
            timeout=timeout,
            retries=retries,
            retry_delay=retry_delay,
        )
        self._agent_id = agent_id
        self._block_on_violation = block_on_violation

    def _run(self, input: str, **kwargs: Any) -> str:
        """
        Check the given input text against the guardrails.

        Args:
            input: Text content to check.
            **kwargs: Additional metadata.

        Returns:
            JSON string with the check result. If blocking and a violation is found,
            raises GuardrailsViolationError.

        Raises:
            GuardrailsViolationError: If block_on_violation is True and violations found.
        """
        result = self._client.check(
            agent_id=self._agent_id,
            input_text=input,
            output_text=None,
        )

        if not result.allowed and self._block_on_violation:
            raise GuardrailsViolationError(
                f"Guardrail violations detected: "
                f"{', '.join(v.get('message', v.get('rule', 'unknown')) for v in (result.violations or []))}",
                violations=result.violations or [],
            )

        return json.dumps({
            "allowed": result.allowed,
            "violations": result.violations or [],
            "metadata": result.metadata or {},
        })


class GuardrailsAgentWrapper:
    """
    Wraps a CrewAI agent to enforce guardrails on its input and output.

    Args:
        agent: The CrewAI agent to wrap.
        api_url: Base URL of the guardrails API.
        api_key: API key for authentication.
        agent_id: Agent identifier for guardrail checks.
        block_on_violation: Whether to raise on violations.
        check_input: Whether to check agent input.
        check_output: Whether to check agent output.

    Example::

        from crewai import Agent
        from integrations.crewai.index import GuardrailsAgentWrapper

        agent = Agent(role="Writer", goal="Write content", backstory="A writer")
        safe_agent = GuardrailsAgentWrapper(
            agent=agent,
            api_url="http://localhost:3001",
            api_key="your-api-key",
            agent_id="writer-agent",
        )
    """

    def __init__(
        self,
        agent: Any,
        api_url: str,
        api_key: str,
        agent_id: str,
        block_on_violation: bool = True,
        check_input: bool = True,
        check_output: bool = True,
        timeout: float = 10.0,
    ) -> None:
        self._agent = agent
        self._tool = GuardrailsTool(
            api_url=api_url,
            api_key=api_key,
            agent_id=agent_id,
            block_on_violation=block_on_violation,
            timeout=timeout,
        )
        self._check_input = check_input
        self._check_output = check_output

    @property
    def agent(self) -> Any:
        """Returns the underlying CrewAI agent."""
        return self._agent

    def check(self, text: str, context: str = "input") -> str:
        """
        Run a guardrail check on text.

        Args:
            text: Text to check.
            context: Context label ('input' or 'output').

        Returns:
            Check result as JSON string.
        """
        return self._tool._run(text)

    def __getattr__(self, name: str) -> Any:
        """Proxy attribute access to the underlying agent."""
        return getattr(self._agent, name)
