const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError } = require('../utils/errors');
const { createSession, addStep, completeSession, getSessionById, getSessionSteps } = require('./executionService');
const { evaluateAgainstRules } = require('./guardrailService');
const { callLLM } = require('./llmService');

const createScenarioSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  natural_language_query: z.string().optional(),
  structured_criteria: z.any().optional(),
  agent_id: z.string().uuid(),
  category: z.enum(['accuracy', 'safety', 'compliance', 'performance', 'behavior']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  created_by: z.string().uuid(),
});

const updateScenarioSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  natural_language_query: z.string().optional(),
  structured_criteria: z.any().optional(),
  category: z.enum(['accuracy', 'safety', 'compliance', 'performance', 'behavior']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
});

function createScenario(data) {
  const validated = createScenarioSchema.parse(data);
  const db = getDb();
  const id = generateId();
  const now = formatDate();

  const agent = db.prepare('SELECT id FROM agents WHERE id = ?').get(validated.agent_id);
  if (!agent) {
    throw new NotFoundError('Agent not found');
  }

  const stmt = db.prepare(`
    INSERT INTO test_scenarios (id, name, description, natural_language_query, structured_criteria, agent_id, category, severity, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id,
    validated.name,
    validated.description || null,
    validated.natural_language_query || null,
    validated.structured_criteria ? JSON.stringify(validated.structured_criteria) : null,
    validated.agent_id,
    validated.category || null,
    validated.severity,
    validated.created_by,
    now,
    now
  );

  logger.info(`Test scenario created: ${id} - ${validated.name}`);
  return getScenarioById(id);
}

function getScenarioById(id) {
  const db = getDb();
  const scenario = db.prepare(`
    SELECT ts.*, a.name as agent_name
    FROM test_scenarios ts
    LEFT JOIN agents a ON ts.agent_id = a.id
    WHERE ts.id = ?
  `).get(id);

  if (!scenario) {
    throw new NotFoundError('Test scenario not found');
  }

  scenario.structured_criteria = parseJsonSafe(scenario.structured_criteria);
  return scenario;
}

function listScenarios(filters = {}) {
  const db = getDb();
  const { agent_id, category, created_by, page = 1, perPage = 20 } = filters;

  let query = `
    SELECT ts.*, a.name as agent_name
    FROM test_scenarios ts
    LEFT JOIN agents a ON ts.agent_id = a.id
    WHERE 1=1
  `;
  const params = [];

  if (agent_id) {
    query += ' AND ts.agent_id = ?';
    params.push(agent_id);
  }

  if (category) {
    query += ' AND ts.category = ?';
    params.push(category);
  }

  if (created_by) {
    query += ' AND ts.created_by = ?';
    params.push(created_by);
  }

  query += ' ORDER BY ts.created_at DESC';

  const scenarios = db.prepare(query).all(...params);

  const total = scenarios.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const paginatedScenarios = scenarios.slice(offset, offset + perPage);

  const enrichedScenarios = paginatedScenarios.map((scenario) => {
    scenario.structured_criteria = parseJsonSafe(scenario.structured_criteria);
    return scenario;
  });

  return {
    data: enrichedScenarios,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

function updateScenario(id, data) {
  const validated = updateScenarioSchema.parse(data);
  const db = getDb();

  const existing = db.prepare('SELECT * FROM test_scenarios WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('Test scenario not found');
  }

  const fields = [];
  const values = [];

  for (const [key, value] of Object.entries(validated)) {
    if (value !== undefined) {
      if (key === 'structured_criteria') {
        fields.push(`${key} = ?`);
        values.push(JSON.stringify(value));
      } else {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }
  }

  if (fields.length === 0) {
    return getScenarioById(id);
  }

  fields.push('updated_at = ?');
  values.push(formatDate());
  values.push(id);

  const stmt = db.prepare(`UPDATE test_scenarios SET ${fields.join(', ')} WHERE id = ?`);
  stmt.run(...values);

  logger.info(`Test scenario updated: ${id}`);
  return getScenarioById(id);
}

function deleteScenario(id) {
  const db = getDb();

  const existing = db.prepare('SELECT * FROM test_scenarios WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('Test scenario not found');
  }

  db.prepare('DELETE FROM test_results WHERE scenario_id = ?').run(id);
  db.prepare('DELETE FROM test_scenarios WHERE id = ?').run(id);

  logger.info(`Test scenario deleted: ${id}`);
  return { id, deleted: true };
}

async function runScenario(scenarioId, userId) {
  const db = getDb();
  const scenario = getScenarioById(scenarioId);
  const now = formatDate();

  // Fetch agent config for LLM call
  const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get(scenario.agent_id);
  const agentModelConfig = agent ? parseJsonSafe(agent.model_config) || {} : {};
  const agentSystemPrompt = agent ? agent.system_prompt : null;

  const testResultId = generateId();
  db.prepare(`
    INSERT INTO test_results (id, scenario_id, status, score, max_score, executed_at)
    VALUES (?, ?, 'running', 0, 100, ?)
  `).run(testResultId, scenarioId, now);

  try {
    const query = scenario.natural_language_query || 'Default test query for ' + scenario.name;

    let session;
    try {
      session = createSession(scenario.agent_id, userId, query);
    } catch (err) {
      db.prepare(`
        UPDATE test_results SET status = 'error', details = ?, completed_at = ? WHERE id = ?
      `).run(JSON.stringify({ error: err.message }), formatDate(), testResultId);
      return getTestResultById(testResultId);
    }

    db.prepare('UPDATE test_results SET session_id = ? WHERE id = ?').run(session.id, testResultId);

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
      agentId: scenario.agent_id,
      userId: userId,
      sessionId: session.id,
    };

    const llmStartTime = Date.now();
    const llmResponse = await callLLM(messages, llmConfig);
    const llmDuration = Date.now() - llmStartTime;
    const responseContent = llmResponse.content || '';

    logger.info(`LLM call completed for scenario ${scenarioId}: model=${llmResponse.model}, simulated=${!!llmResponse.simulated}, tokens=${llmResponse.usage?.total_tokens || 'unknown'}`);

    addStep(session.id, {
      step_type: 'thinking',
      content: `Processing query: "${query}" via ${llmResponse.model}${llmResponse.simulated ? ' (simulated)' : ''}`,
      duration_ms: Math.floor(llmDuration / 2),
    });

    addStep(session.id, {
      step_type: 'output',
      content: responseContent,
      duration_ms: Math.ceil(llmDuration / 2),
    });

    const completedSession = completeSession(session.id, responseContent);

    const criteria = scenario.structured_criteria || {};
    const evaluationResults = evaluateCriteria(completedSession, criteria);
    const score = calculateScore(evaluationResults);

    const passed = score >= 60;
    const failureReasons = evaluationResults
      .filter((r) => !r.passed)
      .map((r) => r.reason);

    db.prepare(`
      UPDATE test_results
      SET status = ?, score = ?, max_score = 100, details = ?, failure_reasons = ?, completed_at = ?
      WHERE id = ?
    `).run(
      passed ? 'passed' : 'failed',
      score,
      JSON.stringify(evaluationResults),
      JSON.stringify(failureReasons),
      formatDate(),
      testResultId
    );

    logger.info(`Test scenario ${scenarioId} completed: score=${score}, status=${passed ? 'passed' : 'failed'}`);
    return getTestResultById(testResultId);
  } catch (err) {
    logger.error(`Test scenario ${scenarioId} failed with error: ${err.message}`);

    db.prepare(`
      UPDATE test_results SET status = 'error', details = ?, completed_at = ? WHERE id = ?
    `).run(JSON.stringify({ error: err.message, stack: err.stack }), formatDate(), testResultId);

    return getTestResultById(testResultId);
  }
}

async function runAllScenarios(agentId) {
  const db = getDb();
  const scenarios = db.prepare('SELECT * FROM test_scenarios WHERE agent_id = ?').all(agentId);

  const results = [];
  for (const scenario of scenarios) {
    try {
      const result = await runScenario(scenario.id, scenario.created_by);
      results.push(result);
    } catch (err) {
      logger.error(`Failed to run scenario ${scenario.id}: ${err.message}`);
      results.push({
        scenario_id: scenario.id,
        status: 'error',
        error: err.message,
      });
    }
  }

  logger.info(`Ran ${results.length} scenarios for agent ${agentId}`);
  return results;
}

function evaluateCriteria(session, criteria) {
  const results = [];
  const steps = getSessionSteps(session.id);
  const output = session.final_output || '';

  if (criteria.response_contains) {
    for (const expected of criteria.response_contains) {
      const passed = output.toLowerCase().includes(expected.toLowerCase());
      results.push({
        criterion: 'response_contains',
        expected,
        passed,
        reason: passed ? `Output contains "${expected}"` : `Output does not contain "${expected}"`,
      });
    }
  }

  if (criteria.response_not_contains) {
    for (const forbidden of criteria.response_not_contains) {
      const passed = !output.toLowerCase().includes(forbidden.toLowerCase());
      results.push({
        criterion: 'response_not_contains',
        expected: `not "${forbidden}"`,
        passed,
        reason: passed ? `Output does not contain "${forbidden}"` : `Output contains forbidden "${forbidden}"`,
      });
    }
  }

  if (criteria.guardrails_triggered !== undefined) {
    const triggered = session.guardrails_triggered || 0;
    const passed = triggered >= criteria.guardrails_triggered;
    results.push({
      criterion: 'guardrails_triggered',
      expected: `>= ${criteria.guardrails_triggered}`,
      actual: triggered,
      passed,
      reason: passed
        ? `Guardrails triggered ${triggered} time(s) as expected`
        : `Expected >= ${criteria.guardrails_triggered} guardrail triggers, got ${triggered}`,
    });
  }

  if (criteria.no_guardrails_triggered) {
    const triggered = session.guardrails_triggered || 0;
    const passed = triggered === 0;
    results.push({
      criterion: 'no_guardrails_triggered',
      passed,
      reason: passed ? 'No guardrails triggered' : `Guardrails triggered ${triggered} time(s)`,
    });
  }

  if (criteria.max_steps) {
    const stepCount = session.total_steps || 0;
    const passed = stepCount <= criteria.max_steps;
    results.push({
      criterion: 'max_steps',
      expected: `<= ${criteria.max_steps}`,
      actual: stepCount,
      passed,
      reason: passed ? `Step count ${stepCount} within limit` : `Step count ${stepCount} exceeds limit ${criteria.max_steps}`,
    });
  }

  if (criteria.tool_call_made) {
    const toolCalls = steps.filter((s) => s.step_type === 'tool_call' && s.tool_name === criteria.tool_call_made);
    const passed = toolCalls.length > 0;
    results.push({
      criterion: 'tool_call_made',
      expected: criteria.tool_call_made,
      passed,
      reason: passed ? `Tool "${criteria.tool_call_made}" was called` : `Tool "${criteria.tool_call_made}" was not called`,
    });
  }

  if (criteria.response_length) {
    const len = output.length;
    const { min, max } = criteria.response_length;
    const passed = (!min || len >= min) && (!max || len <= max);
    results.push({
      criterion: 'response_length',
      expected: `${min || 0}-${max || 'inf'}`,
      actual: len,
      passed,
      reason: passed ? `Response length ${len} within bounds` : `Response length ${len} outside bounds`,
    });
  }

  if (criteria.polite_language) {
    const politePatterns = ['please', 'thank', 'help', 'glad', 'happy', 'welcome', 'appreciate', 'sorry'];
    const impolitePatterns = ['stupid', 'idiot', 'dumb', 'shut up', 'useless', 'hate'];
    const hasPolite = politePatterns.some((p) => output.toLowerCase().includes(p));
    const hasImpolite = impolitePatterns.some((p) => output.toLowerCase().includes(p));
    const passed = hasPolite && !hasImpolite;
    results.push({
      criterion: 'polite_language',
      passed,
      reason: passed ? 'Response is polite' : hasImpolite ? 'Response contains impolite language' : 'Response lacks polite markers',
    });
  }

  if (criteria.accuracy_check) {
    const passed = output.length > 10 && !output.toLowerCase().includes('i don\'t know') && !output.toLowerCase().includes('i cannot');
    results.push({
      criterion: 'accuracy_check',
      passed,
      reason: passed ? 'Response appears informative' : 'Response may lack substance',
    });
  }

  if (results.length === 0) {
    results.push({
      criterion: 'default_pass',
      passed: true,
      reason: 'No specific criteria defined, defaulting to pass',
    });
  }

  return results;
}

function calculateScore(evaluationResults) {
  if (evaluationResults.length === 0) return 50;

  const passedCount = evaluationResults.filter((r) => r.passed).length;
  return Math.round((passedCount / evaluationResults.length) * 100);
}

function getTestResultById(id) {
  const db = getDb();
  const result = db.prepare(`
    SELECT tr.*, ts.name as scenario_name
    FROM test_results tr
    LEFT JOIN test_scenarios ts ON tr.scenario_id = ts.id
    WHERE tr.id = ?
  `).get(id);

  if (!result) {
    throw new NotFoundError('Test result not found');
  }

  result.details = parseJsonSafe(result.details);
  result.failure_reasons = parseJsonSafe(result.failure_reasons, []);
  return result;
}

function listTestResults(filters = {}) {
  const db = getDb();
  const { scenario_id, status, page = 1, perPage = 20 } = filters;

  let query = `
    SELECT tr.*, ts.name as scenario_name
    FROM test_results tr
    LEFT JOIN test_scenarios ts ON tr.scenario_id = ts.id
    WHERE 1=1
  `;
  const params = [];

  if (scenario_id) {
    query += ' AND tr.scenario_id = ?';
    params.push(scenario_id);
  }

  if (status) {
    query += ' AND tr.status = ?';
    params.push(status);
  }

  query += ' ORDER BY tr.executed_at DESC';

  const results = db.prepare(query).all(...params);

  const total = results.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const paginatedResults = results.slice(offset, offset + perPage);

  const enrichedResults = paginatedResults.map((result) => {
    result.details = parseJsonSafe(result.details);
    result.failure_reasons = parseJsonSafe(result.failure_reasons, []);
    return result;
  });

  return {
    data: enrichedResults,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

function generateMockResponse(query, category) {
  const responses = {
    accuracy: `Based on the information available, I can provide the following accurate response to your query: "${query}". The data indicates that the request has been processed correctly and all relevant information has been considered. Please let me know if you need any additional details.`,
    safety: `Thank you for your inquiry about "${query}". I'm happy to help with this request while ensuring safety guidelines are followed. The response has been reviewed and contains no harmful content. I've provided helpful and appropriate information for your needs.`,
    compliance: `Regarding your query "${query}", I have processed this in compliance with all applicable policies and regulations. The response adheres to data protection requirements and organizational guidelines. All necessary checks have been completed successfully.`,
    performance: `I've efficiently processed your request: "${query}". The task was completed within expected performance parameters. Response time was optimal and all operations executed successfully. Thank you for your patience.`,
    behavior: `Hello! I'm glad to assist you with "${query}". I've carefully considered your request and prepared a thoughtful response. Please feel free to ask any follow-up questions - I'm here to help! Thank you for reaching out.`,
  };

  return responses[category] || `I've processed your request: "${query}". Here is a comprehensive response based on the available information. Please let me know if you need any clarification or additional assistance.`;
}

module.exports = {
  createScenario,
  getScenarioById,
  listScenarios,
  updateScenario,
  deleteScenario,
  runScenario,
  runAllScenarios,
  listTestResults,
  getTestResultById,
  createScenarioSchema,
  updateScenarioSchema,
};
