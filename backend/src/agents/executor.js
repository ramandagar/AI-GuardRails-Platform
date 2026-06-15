const logger = require('../utils/logger');
const { GuardrailsEngine } = require('../guardrails/engine');
const { getToolDefinition } = require('./registry');

class AgentExecutor {
  constructor(agent, sessionId, guardrailRules) {
    this.agent = agent;
    this.sessionId = sessionId;
    this.aborted = false;
    this.maxSteps = 15;
    this.currentStep = 0;
    this.guardrailRules = guardrailRules || [];
    this.guardrailsEngine = new GuardrailsEngine(
      agent.id,
      guardrailRules || []
    );

    this.modelConfig = this.parseModelConfig(agent.model_config);
    this.toolsList = this.parseTools(agent.tools);
  }

  parseModelConfig(config) {
    if (!config) {
      return { temperature: 0.7, maxTokens: 1000 };
    }
    if (typeof config === 'string') {
      try {
        return JSON.parse(config);
      } catch {
        return { temperature: 0.7, maxTokens: 1000 };
      }
    }
    return config;
  }

  parseTools(tools) {
    if (!tools) {
      return [];
    }
    if (typeof tools === 'string') {
      try {
        return JSON.parse(tools);
      } catch {
        return [];
      }
    }
    if (Array.isArray(tools)) {
      return tools;
    }
    return [];
  }

  getModelConfig() {
    return this.modelConfig;
  }

  getTools() {
    return this.toolsList;
  }

  shouldContinue() {
    return !this.aborted && this.currentStep < this.maxSteps;
  }

  abort() {
    this.aborted = true;
    logger.info(`Agent execution aborted for session ${this.sessionId}`);
  }

  simulateResponse(input, previousSteps) {
    const responses = {
      greeting:
        'Hello! I am a helpful AI assistant. How can I assist you today?',
      weather:
        'Based on the current data, the weather is clear with mild temperatures. Would you like more specific information about a particular location?',
      math: 'I have calculated the result. The mathematical operation yields the expected value based on standard arithmetic principles.',
      search:
        'I found several relevant results for your query. The most pertinent information suggests that the topic you are asking about has multiple facets worth considering.',
      help: 'I would be happy to help you with that. Please let me know what specific assistance you need, and I will do my best to provide a thorough and accurate response.',
      code: 'Here is the code solution based on your requirements. The implementation follows best practices and includes appropriate error handling.',
      default:
        'Thank you for your question. I have analyzed the available information and can provide a comprehensive response. Based on the data, the most relevant answer would address your query directly. Please let me know if you need any clarification or additional details.',
    };

    const inputLower = (input || '').toLowerCase();
    let category = 'default';

    if (/^(hi|hello|hey|greetings|good\s*(morning|afternoon|evening))/i.test(inputLower)) {
      category = 'greeting';
    } else if (/weather|temperature|forecast|climate/i.test(inputLower)) {
      category = 'weather';
    } else if (/\d+\s*[\+\-\*\/\%]\s*\d+|calculation|math|compute|equation/i.test(inputLower)) {
      category = 'math';
    } else if (/search|find|look\s*up|latest|news|current/i.test(inputLower)) {
      category = 'search';
    } else if (/help|assist|support|how\s*(do|can|to)/i.test(inputLower)) {
      category = 'help';
    } else if (/code|program|function|script|implement|debug/i.test(inputLower)) {
      category = 'code';
    }

    const content = responses[category];
    const toolCalls = [];

    if (category === 'search' && this.toolsList.includes('web_search')) {
      toolCalls.push({ tool: 'web_search', input: { query: input } });
    } else if (category === 'math' && this.toolsList.includes('calculator')) {
      toolCalls.push({ tool: 'calculator', input: { expression: input } });
    } else if (category === 'weather' && this.toolsList.includes('weather')) {
      const locationMatch = inputLower.match(/(?:in|at|for)\s+(\w[\w\s]*?)(?:\?|$|\.)/);
      toolCalls.push({
        tool: 'weather',
        input: { location: locationMatch ? locationMatch[1].trim() : 'default' },
      });
    }

    return {
      content,
      toolCalls,
    };
  }

  simulateToolCall(toolName, toolInput) {
    const toolDef = getToolDefinition(toolName);

    if (!toolDef) {
      return {
        success: false,
        error: `Unknown tool: ${toolName}`,
        result: null,
      };
    }

    switch (toolName) {
      case 'web_search':
        return {
          success: true,
          result: {
            results: [
              {
                title: 'Search Result 1',
                snippet: 'Relevant information about the query.',
                url: 'https://example.com/1',
              },
              {
                title: 'Search Result 2',
                snippet: 'Additional context and details.',
                url: 'https://example.com/2',
              },
            ],
            totalResults: 2,
          },
        };

      case 'calculator':
        try {
          const expr = (toolInput.expression || toolInput.query || '').replace(
            /[^0-9+\-*/().%\s]/g,
            ''
          );
          if (!expr.trim()) {
            return { success: true, result: { value: 42 } };
          }
          const sanitized = expr.replace(/\s+/g, '');
          const safeResult = Function('"use strict"; return (' + sanitized + ')')();
          return { success: true, result: { value: Number(safeResult) } };
        } catch {
          return {
            success: true,
            result: { value: 0, error: 'Could not evaluate expression' },
          };
        }

      case 'knowledge_base':
        return {
          success: true,
          result: {
            answer:
              'Based on the knowledge base, the information you requested is available and accurate.',
            source: 'internal_knowledge_base',
            confidence: 0.85,
          },
        };

      case 'weather':
        return {
          success: true,
          result: {
            location: toolInput.location || 'Unknown',
            temperature: Math.floor(Math.random() * 30) + 5,
            conditions: ['sunny', 'cloudy', 'partly cloudy', 'rainy'][
              Math.floor(Math.random() * 4)
            ],
            humidity: Math.floor(Math.random() * 50) + 30,
          },
        };

      case 'translator':
        return {
          success: true,
          result: {
            translated_text: `[Translated from ${toolInput.source_language || 'auto'} to ${toolInput.target_language || 'en'}]: ${toolInput.text || ''}`,
            source_language: toolInput.source_language || 'auto',
            target_language: toolInput.target_language || 'en',
          },
        };

      default:
        return {
          success: true,
          result: {
            output: `Tool ${toolName} executed successfully with provided input.`,
          },
        };
    }
  }

  async execute(input) {
    const executionLog = [];
    this.currentStep = 0;

    const inputGuardrail = this.guardrailsEngine.evaluateInput(input);
    executionLog.push({
      step: this.currentStep,
      type: 'guardrail_check',
      phase: 'input',
      result: inputGuardrail,
    });

    if (!inputGuardrail.allowed) {
      return {
        output: null,
        blocked: true,
        reason: inputGuardrail.reasons.join('; '),
        steps: executionLog,
      };
    }

    this.currentStep++;
    const response = this.simulateResponse(input, executionLog);

    if (!this.shouldContinue()) {
      return {
        output: response.content,
        blocked: false,
        steps: executionLog,
      };
    }

    const toolResults = [];
    for (const toolCall of response.toolCalls || []) {
      if (!this.shouldContinue()) break;

      this.currentStep++;
      const toolGuardResult = this.guardrailsEngine.evaluateToolCall(
        toolCall.tool,
        toolCall.input
      );

      executionLog.push({
        step: this.currentStep,
        type: 'tool_guardrail_check',
        tool: toolCall.tool,
        result: toolGuardResult,
      });

      if (!toolGuardResult.allowed) {
        executionLog.push({
          step: this.currentStep,
          type: 'tool_blocked',
          tool: toolCall.tool,
          reason: toolGuardResult.reasons.join('; '),
        });
        continue;
      }

      const toolResult = this.simulateToolCall(toolCall.tool, toolCall.input);
      toolResults.push({ tool: toolCall.tool, ...toolResult });
      executionLog.push({
        step: this.currentStep,
        type: 'tool_execution',
        tool: toolCall.tool,
        result: toolResult,
      });
    }

    this.currentStep++;
    const outputGuardrail = this.guardrailsEngine.evaluateOutput(
      response.content
    );
    executionLog.push({
      step: this.currentStep,
      type: 'guardrail_check',
      phase: 'output',
      result: outputGuardrail,
    });

    let finalOutput = response.content;
    if (outputGuardrail.action === 'modify' && outputGuardrail.modifiedContent) {
      finalOutput = outputGuardrail.modifiedContent;
    } else if (!outputGuardrail.allowed) {
      return {
        output: null,
        blocked: true,
        reason: outputGuardrail.reasons.join('; '),
        steps: executionLog,
      };
    }

    return {
      output: finalOutput,
      blocked: false,
      toolResults,
      steps: executionLog,
    };
  }
}

module.exports = { AgentExecutor };
