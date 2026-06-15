'use strict';

const { GuardrailsCallbackHandler, GuardrailViolationError } = require('./index');

/**
 * @module @guardrails-platform/langchain/middleware
 * @description Express middleware factories for LangChain guardrails integration.
 */

/**
 * @typedef {object} MiddlewareConfig
 * @property {string} apiUrl - Base URL of the guardrails API
 * @property {string} apiKey - API key for authentication
 * @property {string} [agentId] - Default agent ID (can be overridden per-request)
 * @property {boolean} [blockOnViolation=true] - Whether to block on violations
 * @property {number} [timeout=10000] - Request timeout in ms
 * @property {function} [resolveAgentId] - Function to resolve agent ID from request
 *   Signature: (req) => string | Promise<string>
 * @property {function} [shouldCheck] - Predicate to decide if request needs checking
 *   Signature: (req) => boolean | Promise<boolean>
 * @property {string[]} [skipPaths] - Paths to skip guardrail checks
 * @property {function} [onViolation] - Callback on violation
 * @property {function} [onError] - Callback on error
 */

/**
 * Creates an Express middleware that attaches a guardrails callback handler to each request.
 * The handler is available at `req.guardrailsHandler` and `req.guardrailsCallbacks`.
 *
 * @param {MiddlewareConfig} config - Middleware configuration
 * @returns {import('express').RequestHandler} Express middleware
 *
 * @example
 * const { guardrailsMiddleware } = require('@guardrails-platform/langchain/middleware');
 *
 * app.use(guardrailsMiddleware({
 *   apiUrl: 'http://localhost:3001',
 *   apiKey: 'your-api-key',
 *   agentId: 'default-agent',
 * }));
 *
 * app.post('/chat', async (req, res) => {
 *   const result = await chain.invoke(
 *     { input: req.body.message },
 *     { callbacks: req.guardrailsCallbacks }
 *   );
 *   res.json({ output: result });
 * });
 */
function guardrailsMiddleware(config) {
  if (!config?.apiUrl || !config?.apiKey) {
    throw new Error('guardrailsMiddleware: apiUrl and apiKey are required');
  }

  const skipPaths = new Set(config.skipPaths || []);
  const resolveAgentId = config.resolveAgentId || (() => config.agentId);
  const shouldCheck = config.shouldCheck || (() => true);

  return async (req, res, next) => {
    try {
      // Skip if path is in skip list
      if (skipPaths.has(req.path)) {
        return next();
      }

      // Check if this request should be guarded
      const check = await shouldCheck(req);
      if (!check) {
        return next();
      }

      // Resolve agent ID
      const agentId = await resolveAgentId(req);
      if (!agentId) {
        return next();
      }

      // Create handler for this request
      const handler = new GuardrailsCallbackHandler({
        apiUrl: config.apiUrl,
        apiKey: config.apiKey,
        agentId,
        blockOnViolation: config.blockOnViolation,
        timeout: config.timeout,
        onViolation: config.onViolation,
        onError: config.onError,
      });

      // Attach to request
      req.guardrailsHandler = handler;
      req.guardrailsCallbacks = [handler];

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Creates an error-handling middleware for GuardrailViolationError.
 * Place this after your routes.
 *
 * @param {object} [options] - Options
 * @param {boolean} [options.includeDetails=true] - Include violation details in response
 * @param {number} [options.statusCode=403] - HTTP status code for violations
 * @returns {import('express').ErrorRequestHandler} Express error middleware
 *
 * @example
 * const { guardrailsErrorHandler } = require('@guardrails-platform/langchain/middleware');
 *
 * app.use(guardrailsErrorHandler({ statusCode: 403 }));
 */
function guardrailsErrorHandler(options = {}) {
  const includeDetails = options.includeDetails !== false;
  const statusCode = options.statusCode || 403;

  return (err, req, res, next) => {
    if (err instanceof GuardrailViolationError) {
      const body = {
        error: 'Guardrail violation',
        message: err.message,
      };

      if (includeDetails) {
        body.violations = err.violations;
        body.details = err.details;
      }

      return res.status(statusCode).json(body);
    }

    next(err);
  };
}

/**
 * Creates a middleware that performs input guardrail checks on the request body.
 * This is a simpler alternative to the full callback handler for request/response patterns.
 *
 * @param {MiddlewareConfig} config - Middleware configuration
 * @param {function} [config.extractInput] - Function to extract checkable input from request body
 *   Default: (body) => body.input || body.message || body.query || body.prompt || JSON.stringify(body)
 * @returns {import('express').RequestHandler} Express middleware
 *
 * @example
 * app.post('/chat',
 *   inputGuardrailsCheck({
 *     apiUrl: 'http://localhost:3001',
 *     apiKey: 'your-api-key',
 *     agentId: 'my-agent',
 *   }),
 *   async (req, res) => {
 *     // If we reach here, input passed guardrails
 *     const result = await processMessage(req.body.input);
 *     res.json({ output: result });
 *   }
 * );
 */
function inputGuardrailsCheck(config) {
  if (!config?.apiUrl || !config?.apiKey) {
    throw new Error('inputGuardrailsCheck: apiUrl and apiKey are required');
  }

  const extractInput = config.extractInput ||
    ((body) => body?.input || body?.message || body?.query || body?.prompt || JSON.stringify(body || {}));

  return async (req, res, next) => {
    try {
      const input = extractInput(req.body);
      if (!input) return next();

      const agentId = typeof config.resolveAgentId === 'function'
        ? await config.resolveAgentId(req)
        : config.agentId;

      if (!agentId) return next();

      const handler = new GuardrailsCallbackHandler({
        apiUrl: config.apiUrl,
        apiKey: config.apiKey,
        agentId,
        blockOnViolation: config.blockOnViolation !== false,
        timeout: config.timeout,
        onViolation: config.onViolation,
        onError: config.onError,
      });

      await handler._check('request_input', input, {
        path: req.path,
        method: req.method,
      });

      req.guardrailsHandler = handler;
      req.guardrailsCallbacks = [handler];
      next();
    } catch (err) {
      if (err instanceof GuardrailViolationError) {
        return res.status(config.violationStatusCode || 403).json({
          error: 'Guardrail violation',
          message: err.message,
          violations: err.violations,
        });
      }
      next(err);
    }
  };
}

module.exports = {
  guardrailsMiddleware,
  guardrailsErrorHandler,
  inputGuardrailsCheck,
};
