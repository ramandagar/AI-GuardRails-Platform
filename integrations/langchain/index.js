'use strict';

/**
 * @module @guardrails-platform/langchain
 * @description LangChain integration for the AI Guardrails Platform.
 * Provides a callback handler that wraps LangChain agents/chains with guardrails.
 */

/**
 * Custom error thrown when a guardrail blocks execution.
 */
class GuardrailViolationError extends Error {
  /**
   * @param {string} message - Error message
   * @param {object} details - Violation details from the API
   */
  constructor(message, details = {}) {
    super(message);
    this.name = 'GuardrailViolationError';
    this.details = details;
    this.violations = details.violations || [];
  }
}

/**
 * @typedef {object} GuardrailsCallbackConfig
 * @property {string} apiUrl - Base URL of the guardrails API (e.g. http://localhost:3001)
 * @property {string} apiKey - API key for authentication
 * @property {string} agentId - Agent identifier for guardrail checks
 * @property {boolean} [blockOnViolation=true] - Whether to throw on violations or just log
 * @property {number} [timeout=10000] - Request timeout in milliseconds
 * @property {number} [retries=3] - Number of retry attempts on transient failures
 * @property {number} [retryDelay=1000] - Base delay between retries in ms (exponential backoff)
 * @property {function} [onViolation] - Optional callback invoked on violation (receives violation details)
 * @property {function} [onError] - Optional callback invoked on API errors
 */

/**
 * @typedef {object} CheckResponse
 * @property {boolean} allowed - Whether the content is allowed
 * @property {Array<object>} violations - List of violations found
 * @property {object} metadata - Additional metadata from the check
 */

/**
 * LangChain callback handler that enforces AI guardrails.
 *
 * Hooks into LangChain's callback system to intercept agent/chain/LLM/tool
 * execution and check inputs/outputs against the guardrails API.
 *
 * @example
 * const { GuardrailsCallbackHandler } = require('@guardrails-platform/langchain');
 *
 * const handler = new GuardrailsCallbackHandler({
 *   apiUrl: 'http://localhost:3001',
 *   apiKey: 'your-api-key',
 *   agentId: 'my-agent',
 * });
 *
 * // Use with any LangChain chain or agent
 * const result = await chain.invoke({ input: 'Hello' }, { callbacks: [handler] });
 */
class GuardrailsCallbackHandler {
  /** @type {string} */
  name = 'GuardrailsCallbackHandler';

  /**
   * Creates a new GuardrailsCallbackHandler.
   * @param {GuardrailsCallbackConfig} config - Configuration options
   * @throws {Error} If required config is missing
   */
  constructor(config) {
    if (!config || typeof config !== 'object') {
      throw new Error('GuardrailsCallbackHandler: config object is required');
    }
    if (!config.apiUrl) {
      throw new Error('GuardrailsCallbackHandler: apiUrl is required');
    }
    if (!config.apiKey) {
      throw new Error('GuardrailsCallbackHandler: apiKey is required');
    }
    if (!config.agentId) {
      throw new Error('GuardrailsCallbackHandler: agentId is required');
    }

    this.apiUrl = config.apiUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.agentId = config.agentId;
    this.blockOnViolation = config.blockOnViolation !== false;
    this.timeout = config.timeout || 10000;
    this.retries = config.retries ?? 3;
    this.retryDelay = config.retryDelay || 1000;
    this.onViolation = config.onViolation || null;
    this.onError = config.onError || null;

    /** @type {Map<string, object>} */
    this._runContexts = new Map();
  }

  /**
   * Makes an HTTP request to the guardrails API with retry logic.
   * @param {string} endpoint - API endpoint path
   * @param {object} body - Request body
   * @returns {Promise<object>} API response
   * @private
   */
  async _request(endpoint, body) {
    const url = `${this.apiUrl}${endpoint}`;
    let lastError;

    for (let attempt = 0; attempt <= this.retries; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeout);

        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (!response.ok) {
          const text = await response.text().catch(() => '');
          const err = new Error(`Guardrails API error: ${response.status} ${text}`);
          err.status = response.status;

          // Don't retry on client errors (4xx)
          if (response.status >= 400 && response.status < 500) {
            throw err;
          }
          lastError = err;
        } else {
          return await response.json();
        }
      } catch (err) {
        if (err.name === 'AbortError') {
          lastError = new Error(`Guardrails API timeout after ${this.timeout}ms`);
        } else if (err.status) {
          throw err; // Client error, don't retry
        } else {
          lastError = err;
        }
      }

      // Exponential backoff
      if (attempt < this.retries) {
        const delay = this.retryDelay * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    throw lastError;
  }

  /**
   * Checks content against the guardrails API and handles violations.
   * @param {string} type - Type of check (e.g. 'input', 'output', 'tool_input', 'tool_output')
   * @param {string} content - Content to check
   * @param {object} [metadata={}] - Additional metadata
   * @returns {Promise<CheckResponse>} Check result
   * @throws {GuardrailViolationError} If blockOnViolation is true and violations found
   * @private
   */
  async _check(type, content, metadata = {}) {
    try {
      const result = await this._request('/api/v1/check', {
        agentId: this.agentId,
        type,
        content,
        metadata,
      });

      if (result && !result.allowed) {
        const violation = {
          type,
          content: content.substring(0, 200),
          violations: result.violations || [],
          metadata: result.metadata || {},
        };

        if (this.onViolation) {
          this.onViolation(violation);
        }

        if (this.blockOnViolation) {
          throw new GuardrailViolationError(
            `Guardrail violation detected (${type}): ${(result.violations || []).map((v) => v.message || v.rule || 'unknown').join(', ')}`,
            violation
          );
        }
      }

      return result;
    } catch (err) {
      if (err instanceof GuardrailViolationError) {
        throw err;
      }

      if (this.onError) {
        this.onError(err);
      }

      // Re-throw unless we're configured to continue on error
      throw err;
    }
  }

  /**
   * Called when a chain starts running.
   * @param {object} chain - The chain that started
   * @param {object} inputs - Input to the chain
   * @param {string} runId - Unique run identifier
   * @param {string} [parentRunId] - Parent run identifier
   * @param {object} [tags] - Tags associated with the run
   * @param {object} [metadata] - Metadata associated with the run
   */
  async onChainStart(chain, inputs, runId, parentRunId, tags, metadata) {
    this._runContexts.set(runId, {
      type: 'chain',
      name: chain?.id?.[chain.id.length - 1] || chain?.name || 'unknown_chain',
      startTime: Date.now(),
    });

    // Check the chain input
    const inputText = typeof inputs === 'string'
      ? inputs
      : inputs?.input || inputs?.query || inputs?.question || JSON.stringify(inputs);

    if (inputText) {
      await this._check('chain_input', inputText, { runId, chainName: chain?.name });
    }
  }

  /**
   * Called when a chain finishes running.
   * @param {object} outputs - Output from the chain
   * @param {string} runId - Unique run identifier
   */
  async onChainEnd(outputs, runId) {
    const ctx = this._runContexts.get(runId);
    this._runContexts.delete(runId);

    const outputText = typeof outputs === 'string'
      ? outputs
      : outputs?.output || outputs?.text || outputs?.result || JSON.stringify(outputs);

    if (outputText) {
      await this._check('chain_output', outputText, {
        runId,
        chainName: ctx?.name,
        duration: ctx ? Date.now() - ctx.startTime : undefined,
      });
    }
  }

  /**
   * Called when an LLM starts running.
   * @param {object} llm - The LLM that started
   * @param {string[]} prompts - Prompts sent to the LLM
   * @param {string} runId - Unique run identifier
   */
  async onLLMStart(llm, prompts, runId) {
    this._runContexts.set(runId, {
      type: 'llm',
      name: llm?.id?.[llm.id.length - 1] || llm?.name || 'unknown_llm',
      startTime: Date.now(),
    });

    // Check each prompt
    for (const prompt of prompts) {
      if (prompt) {
        await this._check('llm_input', prompt, { runId, llmName: llm?.name });
      }
    }
  }

  /**
   * Called when an LLM finishes running.
   * @param {object} output - The LLM output (generations)
   * @param {string} runId - Unique run identifier
   */
  async onLLMEnd(output, runId) {
    const ctx = this._runContexts.get(runId);
    this._runContexts.delete(runId);

    // Extract text from generations
    const generations = output?.generations || output;
    const texts = [];

    if (Array.isArray(generations)) {
      for (const gen of generations) {
        if (Array.isArray(gen)) {
          for (const g of gen) {
            texts.push(g?.text || g?.message?.content || String(g));
          }
        } else if (typeof gen === 'string') {
          texts.push(gen);
        }
      }
    }

    for (const text of texts) {
      if (text) {
        await this._check('llm_output', text, {
          runId,
          llmName: ctx?.name,
          duration: ctx ? Date.now() - ctx.startTime : undefined,
        });
      }
    }
  }

  /**
   * Called when a tool starts running.
   * @param {object} tool - The tool that started
   * @param {string} input - Input to the tool
   * @param {string} runId - Unique run identifier
   */
  async onToolStart(tool, input, runId) {
    this._runContexts.set(runId, {
      type: 'tool',
      name: tool?.name || tool?.id?.[tool.id.length - 1] || 'unknown_tool',
      startTime: Date.now(),
    });

    const inputText = typeof input === 'string' ? input : JSON.stringify(input);
    if (inputText) {
      await this._check('tool_input', inputText, { runId, toolName: tool?.name });
    }
  }

  /**
   * Called when a tool finishes running.
   * @param {string} output - Output from the tool
   * @param {string} runId - Unique run identifier
   */
  async onToolEnd(output, runId) {
    const ctx = this._runContexts.get(runId);
    this._runContexts.delete(runId);

    const outputText = typeof output === 'string' ? output : JSON.stringify(output);
    if (outputText) {
      await this._check('tool_output', outputText, {
        runId,
        toolName: ctx?.name,
        duration: ctx ? Date.now() - ctx.startTime : undefined,
      });
    }
  }

  /**
   * Called when a chain/LLM/tool errors.
   * @param {Error} error - The error that occurred
   * @param {string} runId - Unique run identifier
   */
  async onError(error, runId) {
    this._runContexts.delete(runId);
  }
}

/**
 * Creates an Express middleware that adds guardrails checking to LangChain apps.
 *
 * @param {GuardrailsCallbackConfig} config - Configuration for the guardrails handler
 * @returns {import('express').RequestHandler} Express middleware
 *
 * @example
 * const express = require('express');
 * const { createGuardrailsMiddleware } = require('@guardrails-platform/langchain');
 *
 * const app = express();
 * app.use(createGuardrailsMiddleware({
 *   apiUrl: 'http://localhost:3001',
 *   apiKey: 'your-api-key',
 *   agentId: 'my-agent',
 * }));
 */
function createGuardrailsMiddleware(config) {
  const handler = new GuardrailsCallbackHandler(config);

  return (req, res, next) => {
    req.guardrailsHandler = handler;
    req.guardrailsCallbacks = [handler];
    next();
  };
}

module.exports = {
  GuardrailsCallbackHandler,
  GuardrailViolationError,
  createGuardrailsMiddleware,
};
