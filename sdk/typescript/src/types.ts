/**
 * TypeScript interfaces for the AI Guardrails Platform SDK.
 */

/** A single guardrail violation */
export interface Violation {
  /** Rule identifier that was violated */
  rule: string;
  /** Human-readable violation message */
  message: string;
  /** Violation severity */
  severity: 'low' | 'medium' | 'high' | 'critical';
  /** Violation category */
  category?: string;
  /** Additional violation details */
  details?: Record<string, unknown>;
}

/** Result of a guardrail check */
export interface CheckResult {
  /** Whether the content is allowed */
  allowed: boolean;
  /** List of violations found */
  violations: Violation[];
  /** Additional metadata */
  metadata: Record<string, unknown>;
  /** Agent that was checked against */
  agentId?: string;
  /** When the check was performed */
  checkedAt?: string;
  /** Check duration in milliseconds */
  durationMs?: number;
}

/** A single injection detection */
export interface InjectionDetection {
  /** Type of injection detected */
  type: string;
  /** Confidence score 0-1 */
  confidence: number;
  /** Detected snippet */
  snippet?: string;
  /** Position in text */
  position?: { start: number; end: number };
}

/** Result of an injection scan */
export interface InjectionResult {
  /** Whether the text is safe */
  safe: boolean;
  /** Detected injections */
  injections: InjectionDetection[];
  /** Sensitivity level used */
  sensitivity: 'low' | 'medium' | 'high';
  /** Overall risk score 0-1 */
  score?: number;
}

/** A single redacted PII entity */
export interface RedactedEntity {
  /** PII type (email, phone, ssn, etc.) */
  type: string;
  /** Original text */
  original: string;
  /** Replacement text */
  replacement: string;
  /** Position in original text */
  position: { start: number; end: number };
  /** Detection confidence 0-1 */
  confidence?: number;
}

/** Result of PII redaction */
export interface RedactResult {
  /** Text with PII redacted */
  redactedText: string;
  /** Original text length */
  originalLength: number;
  /** Redacted text length */
  redactedLength: number;
  /** Redacted entities */
  entities: RedactedEntity[];
  /** Redaction strategy used */
  strategy: 'mask' | 'replace' | 'hash' | 'remove';
  /** Number of PII entities found */
  piiCount?: number;
}

/** Agent information */
export interface Agent {
  /** Agent unique identifier */
  id: string;
  /** Agent name */
  name: string;
  /** Agent description */
  description?: string;
  /** Agent status */
  status: 'active' | 'inactive' | 'error';
  /** Creation timestamp */
  createdAt?: string;
  /** Last update timestamp */
  updatedAt?: string;
  /** Agent metadata */
  metadata: Record<string, unknown>;
  /** Number of associated guardrails */
  guardrailsCount?: number;
}

/** A guardrail rule */
export interface Rule {
  /** Rule unique identifier */
  id: string;
  /** Rule name */
  name: string;
  /** Rule type */
  type: string;
  /** Rule description */
  description?: string;
  /** Whether the rule is enabled */
  enabled: boolean;
  /** Rule severity level */
  severity: 'low' | 'medium' | 'high' | 'critical';
  /** Rule configuration */
  config: Record<string, unknown>;
  /** Creation timestamp */
  createdAt?: string;
}

/** Agent trust score */
export interface TrustScore {
  /** Agent identifier */
  agentId: string;
  /** Trust score 0-100 */
  score: number;
  /** Trust level */
  level: 'low' | 'medium' | 'high' | 'critical';
  /** Scoring factors */
  factors: Array<{ name: string; weight: number; value: number }>;
  /** Last score update */
  updatedAt?: string;
  /** Score history */
  history?: Array<{ score: number; timestamp: string }>;
}

/** An execution step */
export interface Step {
  /** Step unique identifier */
  id?: string;
  /** Execution session ID */
  sessionId: string;
  /** Step type */
  type: string;
  /** Step content */
  content: string;
  /** Step timestamp */
  timestamp?: string;
  /** Step metadata */
  metadata: Record<string, unknown>;
  /** Violations found */
  violations: Violation[];
  /** Whether the step was allowed */
  allowed?: boolean;
}

/** An execution session */
export interface Execution {
  /** Execution session ID */
  id: string;
  /** Agent identifier */
  agentId: string;
  /** Execution status */
  status: 'active' | 'completed' | 'failed' | 'blocked';
  /** Start timestamp */
  startedAt?: string;
  /** End timestamp */
  endedAt?: string;
  /** Execution steps */
  steps: Step[];
  /** Original input */
  input?: string;
  /** Final output */
  output?: string;
  /** Total violations in execution */
  violationsCount: number;
  /** Execution metadata */
  metadata: Record<string, unknown>;
}

/** Client configuration options */
export interface GuardrailsClientConfig {
  /** Base URL of the guardrails API */
  baseUrl: string;
  /** API key for authentication */
  apiKey?: string;
  /** Request timeout in milliseconds */
  timeout?: number;
  /** Number of retry attempts */
  retries?: number;
  /** Base delay between retries in milliseconds */
  retryDelay?: number;
  /** Custom fetch implementation */
  fetch?: typeof fetch;
}

/** Error details from the API */
export interface APIErrorDetails {
  /** Error message */
  message: string;
  /** HTTP status code */
  statusCode: number;
  /** Response body */
  body?: string;
}
