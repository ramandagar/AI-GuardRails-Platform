"""
guardrails-platform: Python SDK for the AI Guardrails Platform.

Provides a client for interacting with the guardrails API, including
content checking, injection detection, PII redaction, and agent management.
"""

from guardrails_platform.client import AsyncGuardrailsClient, GuardrailsClient
from guardrails_platform.models import (
    Agent,
    CheckResult,
    Execution,
    InjectionResult,
    RedactResult,
    Rule,
    Step,
    TrustScore,
)

__all__ = [
    "GuardrailsClient",
    "AsyncGuardrailsClient",
    "CheckResult",
    "InjectionResult",
    "RedactResult",
    "Agent",
    "Rule",
    "TrustScore",
    "Execution",
    "Step",
]

__version__ = "1.0.0"
