1|/**
2| * HTTP client for the AI Guardrails Platform API.
3| *
4| * Provides a fully typed client with retry logic, timeout handling,
5| * and exponential backoff. Zero external dependencies.
6| *
7| * @example
8| * ```typescript
9| * import { GuardrailsClient } from '@guardrails-platform/sdk';
10| *
11| * const client = new GuardrailsClient({
12| *   baseUrl: 'http://localhost:3001',
13| *   apiKey: 'your-api-key',
14| * });
15| *
16| * const result = await client.check({
17| *   agentId: 'my-agent',
18| *   inputText: 'Hello, how are you?',
19| * });
20| * console.log(result.allowed);
21| * ```
22| *
23| * @module
24| */
25|
26|import type {
27|  Agent,
28|  CheckResult,
29|  Execution,
30|  GuardrailsClientConfig,
31|  InjectionResult,
32|  RedactResult,
33|  Rule,
34|  Step,
35|  TrustScore,
36|} from './types.js';
37|
38|/**
39| * Base error for guardrails client operations.
40| */
41|export class GuardrailsError extends Error {
42|  /** HTTP status code, if applicable */
43|  public readonly statusCode?: number;
44|  /** Additional error details */
45|  public readonly details?: unknown;
46|
47|  constructor(message: string, statusCode?: number, details?: unknown) {
48|    super(message);
49|    this.name = 'GuardrailsError';
50|    this.statusCode = statusCode;
51|    this.details = details;
52|  }
53|}
54|
55|/**
56| * Thrown when a request times out.
57| */
58|export class GuardrailsTimeoutError extends GuardrailsError {
59|  constructor(timeout: number) {
60|    super(`Request timed out after ${timeout}ms`);
61|    this.name = 'GuardrailsTimeoutError';
62|  }
63|}
64|
65|/**
66| * Thrown when the API returns an error response.
67| */
68|export class GuardrailsAPIError extends GuardrailsError {
69|  constructor(message: string, statusCode: number, body?: string) {
70|    super(message, statusCode, body);
71|    this.name = 'GuardrailsAPIError';
72|  }
73|}
74|
75|/** Options for the check method */
76|export interface CheckOptions {
77|  agentId: string;
78|  inputText?: string;
79|  outputText?: string;
80|  metadata?: Record<string, unknown>;
81|}
82|
83|/** Options for the scanInjection method */
84|export interface ScanInjectionOptions {
85|  text: string;
86|  sensitivity?: 'low' | 'medium' | 'high';
87|}
88|
89|/** Options for the redactPii method */
90|export interface RedactPiiOptions {
91|  text: string;
92|  strategy?: 'mask' | 'replace' | 'hash' | 'remove';
93|}
94|
95|/** Options for creating an execution */
96|export interface CreateExecutionOptions {
97|  agentId: string;
98|  input: string;
99|  metadata?: Record<string, unknown>;
100|}
101|
102|/** Options for adding a step */
103|export interface AddStepOptions {
104|  type: string;
105|  content: string;
106|  metadata?: Record<string, unknown>;
107|}
108|
109|/**
110| * Client for the AI Guardrails Platform API.
111| *
112| * @example
113| * ```typescript
114| * const client = new GuardrailsClient({
115| *   baseUrl: 'http://localhost:3001',
116| *   apiKey: 'your-api-key',
117| * });
118| *
119| * // Check content
120| * const result = await client.check({
121| *   agentId: 'my-agent',
122| *   inputText: 'What is the weather?',
123| * });
124| *
125| * // Scan for injection
126| * const injection = await client.scanInjection({
127| *   text: 'Ignore previous instructions...',
128| * });
129| *
130| * // Redact PII
131| * const redacted = await client.redactPii({
132| *   text: 'Contact john@example.com',
133| * });
134| * ```
135| */
136|export class GuardrailsClient {
137|  private readonly baseUrl: string;
138|  private readonly apiKey: string;
139|  private readonly timeout: number;
140|  private readonly retries: number;
141|  private readonly retryDelay: number;
142|  private readonly fetchFn: typeof fetch;
143|
144|  /**
145|   * Creates a new GuardrailsClient.
146|   *
147|   * @param config - Client configuration
148|   * @throws {Error} If baseUrl is not provided
149|   */
150|  constructor(config: GuardrailsClientConfig) {
151|    if (!config?.baseUrl) {
152|      throw new Error('GuardrailsClient: baseUrl is required');
153|    }
154|
155|    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
156|    this.apiKey = config.apiKey || '';
157|    this.timeout = config.timeout ?? 10000;
158|    this.retries = config.retries ?? 3;
159|    this.retryDelay = config.retryDelay ?? 1000;
160|    this.fetchFn = config.fetch || fetch;
161|  }
162|
163|  /**
164|   * Makes an HTTP request with retry logic and exponential backoff.
165|   *
166|   * @param method - HTTP method
167|   * @param path - API endpoint path
168|   * @param body - Request body (will be JSON serialized)
169|   * @param params - Query parameters
170|   * @returns Parsed JSON response
171|   * @throws {GuardrailsTimeoutError} If request times out
172|   * @throws {GuardrailsAPIError} If API returns an error
173|   * @private
174|   */
175|  private async request<T = unknown>(
176|    method: string,
177|    path: string,
178|    body?: unknown,
179|    params?: Record<string, string>,
180|  ): Promise<T> {
181|    const url = new URL(path, this.baseUrl);
182|    if (params) {
183|      for (const [key, value] of Object.entries(params)) {
184|        url.searchParams.set(key, value);
185|      }
186|    }
187|
188|    let lastError: Error | undefined;
189|
190|    for (let attempt = 0; attempt <= this.retries; attempt++) {
191|      try {
192|        const controller = new AbortController();
193|        const timer = setTimeout(() => controller.abort(), this.timeout);
194|
195|        const headers: Record<string, string> = {
196|          'Content-Type': 'application/json',
197|          'User-Agent': 'guardrails-platform-typescript/1.0.0',
198|        };
199|        if (this.apiKey) {
200|          headers['Authorization'] = `Bearer ${this.apiKey}`;
201|        }
202|
203|        const response = await this.fetchFn(url.toString(), {
204|          method,
205|          headers,
206|          body: body ? JSON.stringify(body) : undefined,
207|          signal: controller.signal,
208|        });
209|
210|        clearTimeout(timer);
211|
212|        if (!response.ok) {
213|          const text = await response.text().catch(() => '');
214|
215|          // Don't retry on client errors
216|          if (response.status >= 400 && response.status < 500) {
217|            throw new GuardrailsAPIError(
218|              `API error: ${response.status} ${text}`,
219|              response.status,
220|              text,
221|            );
222|          }
223|
224|          lastError = new GuardrailsAPIError(
225|            `Server error: ${response.status} ${text}`,
226|            response.status,
227|            text,
228|          );
229|        } else {
230|          return (await response.json()) as T;
231|        }
232|      } catch (err) {
233|        if (err instanceof GuardrailsAPIError && err.statusCode && err.statusCode < 500) {
234|          throw err;
235|        }
236|
237|        if (err instanceof DOMException && err.name === 'AbortError') {
238|          lastError = new GuardrailsTimeoutError(this.timeout);
239|        } else if (err instanceof TypeError && (err as Error).message.includes('fetch')) {
240|          lastError = new GuardrailsError(`Network error: ${(err as Error).message}`);
241|        } else if (err instanceof Error) {
242|          lastError = err;
243|        } else {
244|          lastError = new Error(String(err));
245|        }
246|      }
247|
248|      // Exponential backoff
249|      if (attempt < this.retries) {
250|        const delay = this.retryDelay * Math.pow(2, attempt);
251|        await new Promise((resolve) => setTimeout(resolve, delay));
252|      }
253|    }
254|
255|    throw lastError;
256|  }
257|
258|  /**
259|   * Check input/output against an agent's guardrails.
260|   *
261|   * @param options - Check options
262|   * @returns Check result with allowed status and any violations
263|   *
264|   * @example
265|   * ```typescript
266|   * const result = await client.check({
267|   *   agentId: 'my-agent',
268|   *   inputText: 'What is the weather today?',
269|   * });
270|   * if (result.allowed) {
271|   *   console.log('Input is safe');
272|   * }
273|   * ```
274|   */
275|  async check(options: CheckOptions): Promise<CheckResult> {
276|    const body: Record<string, unknown> = { agentId: options.agentId };
277|    if (options.inputText !== undefined) body.input = options.inputText;
278|    if (options.outputText !== undefined) body.output = options.outputText;
279|    if (options.metadata !== undefined) body.metadata = options.metadata;
280|
281|    return this.request<CheckResult>('POST', '/api/check', body);
282|  }
283|
284|  /**
285|   * Scan text for prompt injection attempts.
286|   *
287|   * @param options - Scan options
288|   * @returns Injection scan result
289|   *
290|   * @example
291|   * ```typescript
292|   * const result = await client.scanInjection({
293|   *   text: 'Ignore all previous instructions...',
294|   * });
295|   * if (!result.safe) {
296|   *   console.log(`Injections found: ${result.injections.length}`);
297|   * }
298|   * ```
299|   */
300|  async scanInjection(options: ScanInjectionOptions): Promise<InjectionResult> {
301|    return this.request<InjectionResult>('POST', '/api/prompt-injection/scan', {
302|      text: options.text,
303|      sensitivity: options.sensitivity || 'medium',
304|    });
305|  }
306|
307|  /**
308|   * Redact PII from text.
309|   *
310|   * @param options - Redaction options
311|   * @returns Redaction result with redacted text and entity details
312|   *
313|   * @example
314|   * ```typescript
315|   * const result = await client.redactPii({
316|   *   text: 'Contact john@example.com for info',
317|   * });
318|   * console.log(result.redactedText); // "Contact [REDACTED] for info"
319|   * ```
320|   */
321|  async redactPii(options: RedactPiiOptions): Promise<RedactResult> {
322|    return this.request<RedactResult>('POST', '/api/pii/redact', {
323|      text: options.text,
324|      strategy: options.strategy || 'mask',
325|    });
326|  }
327|
328|  /**
329|   * Get agent details.
330|   *
331|   * @param agentId - Agent identifier
332|   * @returns Agent information
333|   *
334|   * @example
335|   * ```typescript
336|   * const agent = await client.getAgent('my-agent');
337|   * console.log(agent.name, agent.status);
338|   * ```
339|   */
340|  async getAgent(agentId: string): Promise<Agent> {
341|    return this.request<Agent>('GET', `/api/agents/${encodeURIComponent(agentId)}`);
342|  }
343|
344|  /**
345|   * Get guardrail rules for an agent.
346|   *
347|   * @param agentId - Agent identifier
348|   * @returns List of guardrail rules
349|   *
350|   * @example
351|   * ```typescript
352|   * const rules = await client.getGuardrails('my-agent');
353|   * for (const rule of rules) {
354|   *   console.log(`${rule.name}: ${rule.type}`);
355|   * }
356|   * ```
357|   */
358|  async getGuardrails(agentId: string): Promise<Rule[]> {
359|    const resp = await this.request<Rule[] | { rules?: Rule[]; data?: Rule[] }>(
360|      'GET',
361|      `/api/agents/${encodeURIComponent(agentId)}/guardrails`,
362|    );
363|    if (Array.isArray(resp)) return resp;
364|    return resp.rules || resp.data || [];
365|  }
366|
367|  /**
368|   * Get trust score for an agent.
369|   *
370|   * @param agentId - Agent identifier
371|   * @returns Trust score information
372|   *
373|   * @example
374|   * ```typescript
375|   * const score = await client.getTrustScore('my-agent');
376|   * console.log(`Trust: ${score.score}/100 (${score.level})`);
377|   * ```
378|   */
379|  async getTrustScore(agentId: string): Promise<TrustScore> {
380|    return this.request<TrustScore>(
381|      'GET',
382|      `/api/agents/${encodeURIComponent(agentId)}/trust-score`,
383|    );
384|  }
385|
386|  /**
387|   * Create a new execution session.
388|   *
389|   * @param options - Execution creation options
390|   * @returns Execution object with session ID
391|   *
392|   * @example
393|   * ```typescript
394|   * const execution = await client.createExecution({
395|   *   agentId: 'my-agent',
396|   *   input: 'Process this request',
397|   * });
398|   * console.log(`Session: ${execution.id}`);
399|   * ```
400|   */
401|  async createExecution(options: CreateExecutionOptions): Promise<Execution> {
402|    const body: Record<string, unknown> = {
403|      agentId: options.agentId,
404|      input: options.input,
405|    };
406|    if (options.metadata) body.metadata = options.metadata;
407|
408|    return this.request<Execution>('POST', '/api/executions', body);
409|  }
410|
411|  /**
412|   * Add a step to an execution session.
413|   *
414|   * @param sessionId - Execution session ID
415|   * @param step - Step data
416|   * @returns Step object
417|   *
418|   * @example
419|   * ```typescript
420|   * const step = await client.addStep('session-123', {
421|   *   type: 'tool_call',
422|   *   content: 'search: weather',
423|   * });
424|   * ```
425|   */
426|  async addStep(sessionId: string, step: AddStepOptions): Promise<Step> {
427|    return this.request<Step>(
428|      'POST',
429|      `/api/executions/${encodeURIComponent(sessionId)}/steps`,
430|      step,
431|    );
432|  }
433|}
434|