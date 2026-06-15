"""Pydantic models for the AI Guardrails Platform API."""
from __future__ import annotations
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field

class CheckResult(BaseModel):
    allowed: bool = True
    violations: List[Dict[str, Any]] = Field(default_factory=list)
    pii: Optional[Dict[str, Any]] = None
    injection: Optional[Dict[str, Any]] = None
    timestamp: Optional[str] = None

class InjectionResult(BaseModel):
    is_injection: bool = False
    confidence: float = 0.0
    threshold: float = 0.5
    sensitivity: str = "medium"
    matched_patterns: List[Dict[str, Any]] = Field(default_factory=list)
    categories: List[str] = Field(default_factory=list)
    ml_analysis: Optional[Dict[str, Any]] = Field(None, alias="mlAnalysis")
    recommendation: str = ""
    timestamp: Optional[str] = None

    class Config:
        populate_by_name = True

class RedactedEntity(BaseModel):
    type: str
    label: str
    value: str
    start: int
    end: int
    severity: str = "medium"
    confidence: float = 0.0

class RedactResult(BaseModel):
    redacted_text: str = Field("", alias="redactedText")
    detections: List[RedactedEntity] = Field(default_factory=list)
    strategy: str = "mask"
    pii_count: int = Field(0, alias="piiCount")
    categories: List[str] = Field(default_factory=list)

    class Config:
        populate_by_name = True

class Agent(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    system_prompt: Optional[str] = None
    model_configuration: Optional[Dict[str, Any]] = None
    tools: Optional[List[str]] = None
    status: str = "draft"
    owner_id: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

class Rule(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    type: str
    severity: str = "medium"
    condition: Any = None
    action: str = "flag"
    is_active: bool = True
    agent_id: Optional[str] = None
    created_at: Optional[str] = None

class TrustScore(BaseModel):
    id: Optional[str] = None
    agent_id: Optional[str] = None
    overall_score: float = 0.0
    reliability_score: Optional[float] = None
    safety_score: Optional[float] = None
    accuracy_score: Optional[float] = None
    compliance_score: Optional[float] = None
    performance_score: Optional[float] = None
    risk_level: str = "medium"
    deployment_readiness: str = "not_ready"
    total_sessions: int = 0
    calculated_at: Optional[str] = None

class Execution(BaseModel):
    id: str
    agent_id: str
    user_id: Optional[str] = None
    status: str = "running"
    input: Optional[str] = None
    final_output: Optional[str] = None
    total_steps: int = 0
    guardrails_triggered: int = 0
    guardrails_blocked: int = 0
    trust_score: Optional[float] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None

class Step(BaseModel):
    id: str
    session_id: str
    step_number: int = 0
    step_type: str
    content: Optional[str] = None
    tool_name: Optional[str] = None
    guardrail_action: Optional[str] = None
    duration_ms: Optional[int] = None
    created_at: Optional[str] = None

class Violation(BaseModel):
    type: str
    severity: str
    message: Optional[str] = None
    confidence: Optional[float] = None
