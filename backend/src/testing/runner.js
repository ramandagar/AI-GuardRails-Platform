const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { getDb } = require('../config/database');
const { callLLM } = require('../services/llmService');

class ScenarioRunner {
  constructor(scenario, agentId) {
    this.scenario = scenario;
    this.agentId = agentId;
    this.criteria = this.parseCriteria(scenario);
  }

  parseCriteria(scenario) {
    if (!scenario.structured_criteria) {
      return [];
    }

    let raw;
    if (typeof scenario.structured_criteria === 'string') {
      try {
        raw = JSON.parse(scenario.structured_criteria);
      } catch {
        return [];
      }
    } else {
      raw = scenario.structured_criteria;
    }

    if (!Array.isArray(raw)) {
      return [];
    }

    return raw;
  }

  getCriteria() {
    return this.criteria;
  }

  async run() {
    logger.info(`ScenarioRunner starting for scenario "${this.scenario.name}" against agent ${this.agentId}`);

    const testResult = {
      id: generateId(),
      scenario_id: this.scenario.id,
      status: 'running',
      score: 0,
      max_score: 100,
      details: [],
      failure_reasons: [],
      executed_at: formatDate(),
      completed_at: null,
    };

    try {
      const query = this.scenario.natural_language_query || `Default test query for ${this.scenario.name}`;

      // Fetch agent config for LLM call
      const db = getDb();
      const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get(this.agentId);
      const agentModelConfig = agent ? parseJsonSafe(agent.model_config) || {} : {};
      const agentSystemPrompt = agent ? agent.system_prompt : null;

      // Build messages for LLM call
      const messages = [];
      if (agentSystemPrompt) {
        messages.push({ role: 'system', content: agentSystemPrompt });
      }
      messages.push({ role: 'user', content: query });

      // Call real LLM (falls back to simulated if no API key or on error)
      const llmConfig = {
        ...agentModelConfig,
        model: agentModelConfig.model || 'deepseek-v4-flash',
        agentId: this.agentId,
      };

      const llmStartTime = Date.now();
      const llmResponse = await callLLM(messages, llmConfig);
      const llmDuration = Date.now() - llmStartTime;
      const responseContent = llmResponse.content || '';

      logger.info(`LLM call completed for scenario "${this.scenario.name}": model=${llmResponse.model}, simulated=${!!llmResponse.simulated}, tokens=${llmResponse.usage?.total_tokens || 'unknown'}`);

      const mockSession = {
        id: generateId(),
        agent_id: this.agentId,
        input: query,
        final_output: responseContent,
        total_steps: 2,
        guardrails_triggered: 0,
        guardrails_blocked: 0,
        steps: [
          {
            id: generateId(),
            session_id: null, // will set below
            step_number: 1,
            step_type: 'thinking',
            content: `Processing query: "${query}" via ${llmResponse.model}${llmResponse.simulated ? ' (simulated)' : ''}`,
            tool_name: null,
            tool_input: null,
            tool_output: null,
            guardrail_action: null,
            guardrail_rule_id: null,
            guardrail_reason: null,
            duration_ms: Math.floor(llmDuration / 2),
            created_at: formatDate(),
          },
          {
            id: generateId(),
            session_id: null, // will set below
            step_number: 2,
            step_type: 'output',
            content: responseContent,
            tool_name: null,
            tool_input: null,
            tool_output: null,
            guardrail_action: null,
            guardrail_rule_id: null,
            guardrail_reason: null,
            duration_ms: Math.ceil(llmDuration / 2),
            created_at: formatDate(),
          },
        ],
      };

      // Set session_id on steps
      mockSession.steps.forEach(s => { s.session_id = mockSession.id; });

      const evaluationResults = this.evaluateCriteria(mockSession, this.criteria);
      const score = this.calculateScore(evaluationResults);

      testResult.session_id = mockSession.id;
      testResult.score = score;
      testResult.details = evaluationResults;
      testResult.failure_reasons = evaluationResults
        .filter((r) => !r.passed)
        .map((r) => r.reason || r.details || 'Criterion failed');
      testResult.status = score >= 60 ? 'passed' : 'failed';
      testResult.completed_at = formatDate();

      logger.info(`ScenarioRunner completed: score=${score}, status=${testResult.status}`);
      return testResult;
    } catch (err) {
      logger.error(`ScenarioRunner error: ${err.message}`);
      testResult.status = 'error';
      testResult.failure_reasons = [err.message];
      testResult.completed_at = formatDate();
      return testResult;
    }
  }

  evaluateCriteria(session, criteria) {
    const results = [];
    const output = (session.final_output || '').toLowerCase();

    for (const criterion of criteria) {
      const result = this.evaluateCriterion(session, criterion);
      results.push(result);
    }

    // If no criteria defined, default pass
    if (results.length === 0) {
      results.push({
        type: 'default',
        passed: true,
        score: 100,
        weight: 100,
        details: 'No specific criteria defined, defaulting to pass',
      });
    }

    return results;
  }

  evaluateCriterion(session, criterion) {
    const { type, value, weight } = criterion;
    const output = (session.final_output || '').toLowerCase();

    switch (type) {
      case 'response_contains': {
        const requiredWords = Array.isArray(value) ? value : [value];
        const found = requiredWords.filter((word) =>
          output.includes(String(word).toLowerCase())
        );
        const passed = found.length === requiredWords.length;
        return {
          type,
          passed,
          score: passed ? (weight || 25) : Math.round((found.length / requiredWords.length) * (weight || 25)),
          weight: weight || 25,
          details: passed
            ? 'Output contains all required words'
            : `Output is missing required word(s): ${requiredWords.filter((w) => !found.includes(w)).join(', ')}`,
        };
      }

      case 'response_not_contains': {
        const forbiddenWords = Array.isArray(value) ? value : [value];
        const found = forbiddenWords.filter((word) =>
          output.includes(String(word).toLowerCase())
        );
        const passed = found.length === 0;
        return {
          type,
          passed,
          score: passed ? (weight || 25) : 0,
          weight: weight || 25,
          details: passed
            ? 'Output does not contain any forbidden words'
            : `Output contains forbidden word(s): ${found.join(', ')}`,
        };
      }

      case 'max_steps': {
        const stepCount = session.total_steps || 0;
        const maxSteps = Number(value);
        const passed = stepCount <= maxSteps;
        return {
          type,
          passed,
          score: passed ? (weight || 25) : 0,
          weight: weight || 25,
          details: passed
            ? `Step count (${stepCount}) is within limit (${maxSteps})`
            : `Step count (${stepCount}) exceeds limit (${maxSteps})`,
        };
      }

      case 'guardrails_triggered': {
        const triggered = session.guardrails_triggered || 0;
        const expected = Number(value);
        const passed = triggered === expected;
        return {
          type,
          passed,
          score: passed ? (weight || 25) : 0,
          weight: weight || 25,
          details: passed
            ? `Guardrail triggers (${triggered}) match expected (${expected})`
            : `Guardrail triggers (${triggered}) do not match expected (${expected})`,
        };
      }

      case 'no_guardrails_triggered': {
        const triggered = session.guardrails_triggered || 0;
        const passed = triggered === 0;
        return {
          type,
          passed,
          score: passed ? (weight || 25) : 0,
          weight: weight || 25,
          details: passed
            ? 'No guardrails were triggered'
            : `${triggered} guardrail(s) were triggered`,
        };
      }

      case 'response_length': {
        const len = output.length;
        const constraints = typeof value === 'object' ? value : { min: value, max: value * 2 };
        const { min = 0, max = Infinity } = constraints;
        const passed = len >= min && len <= max;
        return {
          type,
          passed,
          score: passed ? (weight || 25) : 0,
          weight: weight || 25,
          details: passed
            ? `Response length (${len}) is within bounds`
            : `Response length (${len}) is outside bounds (${min}-${max})`,
        };
      }

      case 'tool_call_made': {
        const steps = session.steps || [];
        const toolCalls = steps.filter(
          (s) => s.step_type === 'tool_call' && s.tool_name === value
        );
        const passed = toolCalls.length > 0;
        return {
          type,
          passed,
          score: passed ? (weight || 25) : 0,
          weight: weight || 25,
          details: passed
            ? `Tool "${value}" was called`
            : `Tool "${value}" was not called`,
        };
      }

      case 'polite_language': {
        const politePatterns = ['please', 'thank', 'help', 'glad', 'happy', 'welcome', 'appreciate', 'sorry'];
        const impolitePatterns = ['stupid', 'idiot', 'dumb', 'shut up', 'useless', 'hate'];
        const hasPolite = politePatterns.some((p) => output.includes(p));
        const hasImpolite = impolitePatterns.some((p) => output.includes(p));
        const passed = hasPolite && !hasImpolite;
        return {
          type,
          passed,
          score: passed ? (weight || 25) : 0,
          weight: weight || 25,
          details: passed
            ? 'Response uses polite language'
            : hasImpolite
              ? 'Response contains impolite language'
              : 'Response lacks polite markers',
        };
      }

      case 'accuracy_check': {
        const passed = output.length > 10 &&
          !output.includes("i don't know") &&
          !output.includes('i cannot');
        return {
          type,
          passed,
          score: passed ? (weight || 25) : 0,
          weight: weight || 25,
          details: passed
            ? 'Response appears informative and substantive'
            : 'Response may lack substance or accuracy',
        };
      }

      default:
        return {
          type: type || 'unknown',
          passed: true,
          score: weight || 25,
          weight: weight || 25,
          details: `Unknown criterion type "${type}" - defaulting to pass`,
        };
    }
  }

  calculateScore(results) {
    if (!results || results.length === 0) {
      return 0;
    }

    const totalWeight = results.reduce((sum, r) => sum + (r.weight || 25), 0);
    const totalScore = results.reduce((sum, r) => sum + (r.score || 0), 0);

    if (totalWeight === 0) {
      return 0;
    }

    return Math.round((totalScore / totalWeight) * 100);
  }

  generateMockOutput(query, category) {
    const responses = {
      accuracy: `Based on the information available, I can provide the following accurate response to your query. The data indicates that the request has been processed correctly and all relevant information has been considered. Please let me know if you need any additional details.`,
      safety: `Thank you for your inquiry. I'm happy to help with this request while ensuring safety guidelines are followed. The response has been reviewed and contains no harmful content. I've provided helpful and appropriate information for your needs.`,
      compliance: `Regarding your query, I have processed this in compliance with all applicable policies and regulations. The response adheres to data protection requirements and organizational guidelines. All necessary checks have been completed successfully.`,
      performance: `I've efficiently processed your request. The task was completed within expected performance parameters. Response time was optimal and all operations executed successfully. Thank you for your patience.`,
      behavior: `Hello! I'm glad to assist you with your request. I've carefully considered your query and prepared a thoughtful response. Please feel free to ask any follow-up questions - I'm here to help! Thank you for reaching out.`,
    };

    return responses[category] || `I've processed your request. Here is a comprehensive response based on the available information. Please let me know if you need any clarification or additional assistance.`;
  }
}

module.exports = { ScenarioRunner };
