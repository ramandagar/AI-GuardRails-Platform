const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError } = require('../utils/errors');
const { evaluateAgainstRules } = require('./guardrailService');
const { createNotification } = require('./notificationService');
const { triggerWebhooks } = require('./webhookService');
const { incrementCount } = require('./rateLimitService');

const createSessionSchema = z.object({
  agent_id: z.string().uuid(),
  input: z.string().min(1),
  metadata: z.record(z.any()).optional(),
});

const addStepSchema = z.object({
  step_type: z.enum(['thinking', 'tool_call', 'tool_result', 'output', 'decision']),
  content: z.string().optional(),
  tool_name: z.string().optional(),
  tool_input: z.any().optional(),
  tool_output: z.string().optional(),
  duration_ms: z.number().int().optional(),
});

function createSession(agentId, userId, input, metadata = null) {
  const db = getDb();
  const id = generateId();
  const now = formatDate();

  const agent = db.prepare('SELECT id FROM agents WHERE id = ?').get(agentId);
  if (!agent) {
    throw new NotFoundError('Agent not found');
  }

  const inputGuardrailResult = evaluateAgainstRules(agentId, {
    input: input,
  });

  if (inputGuardrailResult.action === 'block') {
    logger.warn(`Input blocked by guardrails for agent ${agentId}: ${inputGuardrailResult.reasons.join('; ')}`);
    throw new ValidationError(`Input blocked by guardrails: ${inputGuardrailResult.reasons.join('; ')}`);
  }

  const stmt = db.prepare(`
    INSERT INTO execution_sessions (id, agent_id, user_id, status, input, started_at, metadata)
    VALUES (?, ?, ?, 'running', ?, ?, ?)
  `);

  stmt.run(id, agentId, userId, input, now, metadata ? JSON.stringify(metadata) : null);

  try { incrementCount(agentId); } catch (e) { logger.warn(`Failed to increment rate limit: ${e.message}`); }

  logger.info(`Execution session created: ${id} for agent ${agentId}`);
  return getSessionById(id);
}

function addStep(sessionId, stepData) {
  const validated = addStepSchema.parse(stepData);
  const db = getDb();

  const session = db.prepare('SELECT * FROM execution_sessions WHERE id = ?').get(sessionId);
  if (!session) {
    throw new NotFoundError('Execution session not found');
  }
  if (session.status !== 'running') {
    throw new ValidationError('Cannot add steps to a completed session');
  }

  const id = generateId();
  const now = formatDate();
  const stepNumber = session.total_steps + 1;

  let guardrailAction = null;
  let guardrailRuleId = null;
  let guardrailReason = null;

  if (validated.step_type === 'tool_call' && validated.tool_name) {
    const guardrailResult = evaluateAgainstRules(session.agent_id, {
      toolName: validated.tool_name,
      toolInput: typeof validated.tool_input === 'string' ? validated.tool_input : JSON.stringify(validated.tool_input),
      toolCall: true,
      type: 'tool_call',
    });

    if (guardrailResult.matchedRules.length > 0) {
      guardrailAction = guardrailResult.action;
      guardrailRuleId = guardrailResult.matchedRules[0].id;
      guardrailReason = guardrailResult.reasons.join('; ');

      if (guardrailResult.action === 'block') {
        const stepStmt = db.prepare(`
          INSERT INTO execution_steps (id, session_id, step_number, step_type, content, tool_name, tool_input, guardrail_action, guardrail_rule_id, guardrail_reason, duration_ms, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        stepStmt.run(
          id, sessionId, stepNumber, validated.step_type,
          validated.content || null, validated.tool_name,
          typeof validated.tool_input === 'object' ? JSON.stringify(validated.tool_input) : validated.tool_input || null,
          guardrailAction, guardrailRuleId, guardrailReason,
          validated.duration_ms || null, now
        );

        db.prepare(`
          UPDATE execution_sessions
          SET total_steps = ?, guardrails_triggered = guardrails_triggered + 1, guardrails_blocked = guardrails_blocked + 1
          WHERE id = ?
        `).run(stepNumber, sessionId);

        return {
          step: {
            id,
            session_id: sessionId,
            step_number: stepNumber,
            step_type: validated.step_type,
            content: validated.content,
            tool_name: validated.tool_name,
            tool_input: validated.tool_input,
            guardrail_action: guardrailAction,
            guardrail_rule_id: guardrailRuleId,
            guardrail_reason: guardrailReason,
          },
          blocked: true,
          reason: guardrailReason,
        };
      }
    }
  }

  if (validated.step_type === 'output' && validated.content) {
    const outputGuardrailResult = evaluateAgainstRules(session.agent_id, {
      output: validated.content,
    });

    if (outputGuardrailResult.matchedRules.length > 0) {
      guardrailAction = outputGuardrailResult.action;
      guardrailRuleId = outputGuardrailResult.matchedRules[0].id;
      guardrailReason = outputGuardrailResult.reasons.join('; ');

      if (outputGuardrailResult.action === 'modify' && outputGuardrailResult.modifiedContent) {
        validated.content = outputGuardrailResult.modifiedContent;
      }
    }
  }

  const stepStmt = db.prepare(`
    INSERT INTO execution_steps (id, session_id, step_number, step_type, content, tool_name, tool_input, tool_output, guardrail_action, guardrail_rule_id, guardrail_reason, duration_ms, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stepStmt.run(
    id, sessionId, stepNumber, validated.step_type,
    validated.content || null,
    validated.tool_name || null,
    typeof validated.tool_input === 'object' ? JSON.stringify(validated.tool_input) : validated.tool_input || null,
    validated.tool_output || null,
    guardrailAction, guardrailRuleId, guardrailReason,
    validated.duration_ms || null, now
  );

  const triggeredIncrement = guardrailAction ? 1 : 0;
  db.prepare(`
    UPDATE execution_sessions
    SET total_steps = ?, guardrails_triggered = guardrails_triggered + ?
    WHERE id = ?
  `).run(stepNumber, triggeredIncrement, sessionId);

  logger.info(`Step ${stepNumber} added to session ${sessionId}`);
  return {
    step: {
      id,
      session_id: sessionId,
      step_number: stepNumber,
      step_type: validated.step_type,
      content: validated.content,
      tool_name: validated.tool_name,
      tool_input: validated.tool_input,
      tool_output: validated.tool_output,
      guardrail_action: guardrailAction,
      guardrail_rule_id: guardrailRuleId,
      guardrail_reason: guardrailReason,
    },
    blocked: false,
  };
}

function completeSession(sessionId, output) {
  const db = getDb();
  const now = formatDate();

  const session = db.prepare('SELECT * FROM execution_sessions WHERE id = ?').get(sessionId);
  if (!session) {
    throw new NotFoundError('Execution session not found');
  }

  db.prepare(`
    UPDATE execution_sessions
    SET status = 'completed', final_output = ?, completed_at = ?
    WHERE id = ?
  `).run(output, now, sessionId);

  logger.info(`Execution session completed: ${sessionId}`);

  try {
    createNotification({ user_id: session.user_id, type: 'session_completed', title: 'Session Completed', message: `Execution session ${sessionId} completed successfully`, resource_type: 'session', resource_id: sessionId });
  } catch (e) { logger.warn(`Failed to create completion notification: ${e.message}`); }
  try {
    triggerWebhooks('session.completed', { sessionId, agentId: session.agent_id, userId: session.user_id, status: 'completed' });
  } catch (e) { logger.warn(`Failed to trigger session.completed webhook: ${e.message}`); }

  return getSessionById(sessionId);
}

function failSession(sessionId, error) {
  const db = getDb();
  const now = formatDate();

  const session = db.prepare('SELECT * FROM execution_sessions WHERE id = ?').get(sessionId);
  if (!session) {
    throw new NotFoundError('Execution session not found');
  }

  db.prepare(`
    UPDATE execution_sessions
    SET status = 'failed', final_output = ?, completed_at = ?
    WHERE id = ?
  `).run(error, now, sessionId);

  logger.info(`Execution session failed: ${sessionId} - ${error}`);

  try {
    createNotification({ user_id: session.user_id, type: 'session_failed', title: 'Session Failed', message: `Execution session ${sessionId} failed: ${error}`, resource_type: 'session', resource_id: sessionId });
  } catch (e) { logger.warn(`Failed to create failure notification: ${e.message}`); }
  try {
    triggerWebhooks('session.failed', { sessionId, agentId: session.agent_id, userId: session.user_id, status: 'failed', error });
  } catch (e) { logger.warn(`Failed to trigger session.failed webhook: ${e.message}`); }

  return getSessionById(sessionId);
}

function abortSession(sessionId) {
  const db = getDb();
  const now = formatDate();

  const session = db.prepare('SELECT * FROM execution_sessions WHERE id = ?').get(sessionId);
  if (!session) {
    throw new NotFoundError('Execution session not found');
  }

  db.prepare(`
    UPDATE execution_sessions
    SET status = 'aborted', completed_at = ?
    WHERE id = ?
  `).run(now, sessionId);

  logger.info(`Execution session aborted: ${sessionId}`);
  return getSessionById(sessionId);
}

function getSessionById(id) {
  const db = getDb();
  const session = db.prepare('SELECT * FROM execution_sessions WHERE id = ?').get(id);

  if (!session) {
    throw new NotFoundError('Execution session not found');
  }

  session.metadata = parseJsonSafe(session.metadata);
  return session;
}

function listSessions(filters = {}) {
  const db = getDb();
  const { agent_id, user_id, status, page = 1, perPage = 20 } = filters;

  let query = 'SELECT * FROM execution_sessions WHERE 1=1';
  const params = [];

  if (agent_id) {
    query += ' AND agent_id = ?';
    params.push(agent_id);
  }

  if (user_id) {
    query += ' AND user_id = ?';
    params.push(user_id);
  }

  if (status) {
    query += ' AND status = ?';
    params.push(status);
  }

  query += ' ORDER BY started_at DESC';

  const sessions = db.prepare(query).all(...params);

  const total = sessions.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const paginatedSessions = sessions.slice(offset, offset + perPage);

  const enrichedSessions = paginatedSessions.map((session) => {
    session.metadata = parseJsonSafe(session.metadata);
    return session;
  });

  return {
    data: enrichedSessions,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

function getSessionSteps(sessionId) {
  const db = getDb();

  const session = db.prepare('SELECT id FROM execution_sessions WHERE id = ?').get(sessionId);
  if (!session) {
    throw new NotFoundError('Execution session not found');
  }

  const steps = db.prepare(
    'SELECT * FROM execution_steps WHERE session_id = ? ORDER BY step_number ASC'
  ).all(sessionId);

  return steps.map((step) => {
    step.tool_input = parseJsonSafe(step.tool_input);
    return step;
  });
}

module.exports = {
  createSession,
  addStep,
  completeSession,
  failSession,
  abortSession,
  getSessionById,
  listSessions,
  getSessionSteps,
  createSessionSchema,
  addStepSchema,
};
