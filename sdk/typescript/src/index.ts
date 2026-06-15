/**
 * @guardrails-platform/sdk - TypeScript SDK for the AI Guardrails Platform.
 *
 * @example
 * ```typescript
 * import { GuardrailsClient } from '@guardrails-platform/sdk';
 *
 * const client = new GuardrailsClient({
 *   baseUrl: 'http://localhost:3001',
 *   apiKey: 'your-api-key',
 * });
 *
 * const result = await client.check({
 *   agentId: 'my-agent',
 *   inputText: 'Hello',
 * });
 * ```
 *
 * @module
 */

export {
  GuardrailsClient,
  GuardrailsError,
  GuardrailsTimeoutError,
  GuardrailsAPIError,
} from './client.js';

export type {
  CheckOptions,
  ScanInjectionOptions,
  RedactPiiOptions,
  CreateExecutionOptions,
  AddStepOptions,
} from './client.js';

export type {
  Agent,
  APIErrorDetails,
  CheckResult,
  Execution,
  GuardrailsClientConfig,
  InjectionDetection,
  InjectionResult,
  RedactedEntity,
  RedactResult,
  Rule,
  Step,
  TrustScore,
  Violation,
} from './types.js';
