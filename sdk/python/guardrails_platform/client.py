"""
HTTP client for the AI Guardrails Platform API.

Provides both synchronous and asynchronous clients with retry logic,
timeout handling, and comprehensive type annotations.
"""
from __future__ import annotations
import asyncio
import time
from typing import Any, Dict, List, Optional
import httpx
from guardrails_platform.models import CheckResult, InjectionResult, RedactResult, Agent, Rule, TrustScore, Execution, Step

class GuardrailsAPIError(Exception):
    def __init__(self, status_code: int, message: str, details: Any = None):
        self.status_code = status_code
        self.message = message
        self.details = details
        super().__init__(f"API error {status_code}: {message}")

class GuardrailsClient:
    """Synchronous client for the Guardrails Platform API."""

    def __init__(self, base_url: str = "http://localhost:3001", api_key: str = "", timeout: float = 30.0, max_retries: int = 3):
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key
        self._timeout = timeout
        self._max_retries = max_retries
        self._client = httpx.Client(base_url=self._base_url, timeout=timeout, headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"})

    def _request(self, method: str, path: str, json_data: Any = None, params: Any = None) -> Dict:
        last_error = None
        for attempt in range(self._max_retries):
            try:
                resp = self._client.request(method, path, json=json_data, params=params)
                if resp.status_code >= 400:
                    raise GuardrailsAPIError(resp.status_code, resp.text)
                return resp.json().get("data", resp.json())
            except httpx.TimeoutException as e:
                last_error = e
                if attempt < self._max_retries - 1:
                    time.sleep(2 ** attempt)
            except GuardrailsAPIError:
                raise
            except Exception as e:
                last_error = e
                if attempt < self._max_retries - 1:
                    time.sleep(2 ** attempt)
        raise last_error

    def check(self, agent_id: str, input_text: str, output_text: Optional[str] = None, options: Optional[Dict] = None) -> CheckResult:
        """Check input/output against an agent's guardrails."""
        data = {"agent_id": agent_id, "input_text": input_text}
        if output_text:
            data["output_text"] = output_text
        if options:
            data["options"] = options
        resp = self._request("POST", "/api/check", json_data=data)
        return CheckResult(**resp)

    def scan_injection(self, text: str, sensitivity: str = "medium") -> InjectionResult:
        """Scan text for prompt injection attempts."""
        resp = self._request("POST", "/api/prompt-injection/scan", json_data={"text": text, "sensitivity": sensitivity})
        return InjectionResult(**resp)

    def redact_pii(self, text: str, strategy: str = "mask") -> RedactResult:
        """Detect and redact PII from text."""
        resp = self._request("POST", "/api/pii/redact", json_data={"text": text, "strategy": strategy})
        return RedactResult(**resp)

    def get_agent(self, agent_id: str) -> Agent:
        """Get agent details."""
        resp = self._request("GET", f"/api/agents/{agent_id}")
        return Agent(**resp)

    def list_agents(self) -> List[Agent]:
        """List all agents."""
        resp = self._request("GET", "/api/agents")
        return [Agent(**a) for a in resp]

    def get_guardrails(self, agent_id: Optional[str] = None) -> List[Rule]:
        """Get guardrail rules, optionally filtered by agent."""
        params = {"agent_id": agent_id} if agent_id else None
        resp = self._request("GET", "/api/guardrails", params=params)
        return [Rule(**r) for r in resp]

    def get_trust_score(self, agent_id: str) -> TrustScore:
        """Get trust score for an agent."""
        resp = self._request("GET", f"/api/trust/{agent_id}")
        return TrustScore(**resp)

    def create_execution(self, agent_id: str, input_text: str, metadata: Optional[Dict] = None) -> Execution:
        """Create an execution session."""
        data = {"agent_id": agent_id, "input": input_text}
        if metadata:
            data["metadata"] = metadata
        resp = self._request("POST", "/api/executions", json_data=data)
        return Execution(**resp)

    def add_step(self, session_id: str, step_type: str, content: Optional[str] = None, **kwargs) -> Step:
        """Add a step to an execution session."""
        data = {"step_type": step_type, **kwargs}
        if content:
            data["content"] = content
        resp = self._request("POST", f"/api/executions/{session_id}/steps", json_data=data)
        return Step(**resp)


class AsyncGuardrailsClient:
    """Async client for the Guardrails Platform API."""

    def __init__(self, base_url: str = "http://localhost:3001", api_key: str = "", timeout: float = 30.0, max_retries: int = 3):
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key
        self._timeout = timeout
        self._max_retries = max_retries
        self._client = httpx.AsyncClient(base_url=self._base_url, timeout=timeout, headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"})

    async def _request(self, method: str, path: str, json_data: Any = None, params: Any = None) -> Dict:
        last_error = None
        for attempt in range(self._max_retries):
            try:
                resp = await self._client.request(method, path, json=json_data, params=params)
                if resp.status_code >= 400:
                    raise GuardrailsAPIError(resp.status_code, resp.text)
                return resp.json().get("data", resp.json())
            except httpx.TimeoutException as e:
                last_error = e
                if attempt < self._max_retries - 1:
                    await asyncio.sleep(2 ** attempt)
            except GuardrailsAPIError:
                raise
            except Exception as e:
                last_error = e
                if attempt < self._max_retries - 1:
                    await asyncio.sleep(2 ** attempt)
        raise last_error

    async def check(self, agent_id: str, input_text: str, output_text: Optional[str] = None, options: Optional[Dict] = None) -> CheckResult:
        data = {"agent_id": agent_id, "input_text": input_text}
        if output_text: data["output_text"] = output_text
        if options: data["options"] = options
        resp = await self._request("POST", "/api/check", json_data=data)
        return CheckResult(**resp)

    async def scan_injection(self, text: str, sensitivity: str = "medium") -> InjectionResult:
        resp = await self._request("POST", "/api/prompt-injection/scan", json_data={"text": text, "sensitivity": sensitivity})
        return InjectionResult(**resp)

    async def redact_pii(self, text: str, strategy: str = "mask") -> RedactResult:
        resp = await self._request("POST", "/api/pii/redact", json_data={"text": text, "strategy": strategy})
        return RedactResult(**resp)

    async def get_agent(self, agent_id: str) -> Agent:
        resp = await self._request("GET", f"/api/agents/{agent_id}")
        return Agent(**resp)

    async def get_guardrails(self, agent_id: Optional[str] = None) -> List[Rule]:
        params = {"agent_id": agent_id} if agent_id else None
        resp = await self._request("GET", "/api/guardrails", params=params)
        return [Rule(**r) for r in resp]

    async def get_trust_score(self, agent_id: str) -> TrustScore:
        resp = await self._request("GET", f"/api/trust/{agent_id}")
        return TrustScore(**resp)

    async def create_execution(self, agent_id: str, input_text: str, metadata: Optional[Dict] = None) -> Execution:
        data = {"agent_id": agent_id, "input": input_text}
        if metadata: data["metadata"] = metadata
        resp = await self._request("POST", "/api/executions", json_data=data)
        return Execution(**resp)

    async def add_step(self, session_id: str, step_type: str, content: Optional[str] = None, **kwargs) -> Step:
        data = {"step_type": step_type, **kwargs}
        if content: data["content"] = content
        resp = await self._request("POST", f"/api/executions/{session_id}/steps", json_data=data)
        return Step(**resp)

    async def close(self):
        await self._client.aclose()

    async def __aenter__(self): return self
    async def __aexit__(self, *args): await self.close()
