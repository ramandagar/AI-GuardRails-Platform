const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_ESCALATION_POLICIES_TABLE = `CREATE TABLE IF NOT EXISTS escalation_policies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  agent_id TEXT,
  trigger_type TEXT NOT NULL CHECK(trigger_type IN ('confidence_threshold', 'risk_level', 'guardrail_trigger', 'manual', 'timeout')),
  trigger_value TEXT,
  escalation_channel TEXT DEFAULT 'dashboard' CHECK(escalation_channel IN ('dashboard', 'email', 'slack', 'webhook')),
  assignee_id TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_ESCALATION_REQUESTS_TABLE = `CREATE TABLE IF NOT EXISTS escalation_requests (
  id TEXT PRIMARY KEY,
  policy_id TEXT,
  agent_id TEXT NOT NULL,
  session_id TEXT,
  trigger_reason TEXT NOT NULL,
  context TEXT,
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'acknowledged', 'resolved', 'dismissed')),
  assigned_to TEXT,
  resolution TEXT,
  resolved_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  const db = getDb();
  db.exec(CREATE_ESCALATION_POLICIES_TABLE);
  db.exec(CREATE_ESCALATION_REQUESTS_TABLE);
  logger.info('Escalation tables initialized');
}

function createPolicy(data) {
  const db = getDb();
  const id = generateId();

  // Validate trigger_value based on trigger_type
  if (data.trigger_type === 'confidence_threshold' && data.trigger_value) {
    const val = parseFloat(data.trigger_value);
    if (isNaN(val) || val < 0 || val > 1) {
      throw new Error('confidence_threshold trigger_value must be a number between 0 and 1');
    }
  }

  db.prepare(`INSERT INTO escalation_policies
    (id, name, agent_id, trigger_type, trigger_value, escalation_channel, assignee_id, is_active)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(
      id,
      data.name,
      data.agent_id || null,
      data.trigger_type,
      data.trigger_value || null,
      data.escalation_channel || 'dashboard',
      data.assignee_id || null,
      data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1
    );

  logger.info(`Created escalation policy: ${data.name}`);
  return db.prepare('SELECT * FROM escalation_policies WHERE id = ?').get(id);
}

function listPolicies() {
  const db = getDb();
  return db.prepare('SELECT * FROM escalation_policies ORDER BY created_at DESC').all();
}

function checkEscalationNeeded(agentId, sessionId, context = {}) {
  const db = getDb();

  // Find active policies for this agent (or global policies)
  const policies = db.prepare(
    `SELECT * FROM escalation_policies WHERE is_active = 1 AND (agent_id = ? OR agent_id IS NULL)`
  ).all(agentId);

  if (policies.length === 0) {
    return { escalation_needed: false, reason: 'No active escalation policies' };
  }

  const triggers = [];

  for (const policy of policies) {
    let shouldEscalate = false;
    let reason = '';

    switch (policy.trigger_type) {
      case 'confidence_threshold': {
        const threshold = parseFloat(policy.trigger_value || '0.5');
        const confidence = context.confidence || 1.0;
        if (confidence < threshold) {
          shouldEscalate = true;
          reason = `Confidence ${confidence.toFixed(2)} below threshold ${threshold}`;
        }
        break;
      }
      case 'risk_level': {
        const allowedLevels = (policy.trigger_value || 'high,critical').split(',');
        const riskLevel = context.risk_level || 'low';
        if (allowedLevels.includes(riskLevel)) {
          shouldEscalate = true;
          reason = `Risk level "${riskLevel}" matches escalation criteria`;
        }
        break;
      }
      case 'guardrail_trigger': {
        const guardrailTypes = (policy.trigger_value || '').split(',');
        const triggeredType = context.guardrail_type || '';
        if (guardrailTypes.includes(triggeredType) || context.guardrail_triggered) {
          shouldEscalate = true;
          reason = `Guardrail triggered: ${triggeredType || 'unknown type'}`;
        }
        break;
      }
      case 'timeout': {
        const timeoutMs = parseInt(policy.trigger_value || '30000');
        const elapsed = context.elapsed_ms || 0;
        if (elapsed > timeoutMs) {
          shouldEscalate = true;
          reason = `Agent timeout: ${elapsed}ms exceeds ${timeoutMs}ms limit`;
        }
        break;
      }
      case 'manual': {
        shouldEscalate = !!context.request_manual_escalation;
        reason = 'Manual escalation requested';
        break;
      }
    }

    if (shouldEscalate) {
      triggers.push({ policy, reason });
    }
  }

  if (triggers.length === 0) {
    return { escalation_needed: false, policies_checked: policies.length };
  }

  // Create escalation for the highest priority trigger
  const primaryTrigger = triggers[0];
  const escalation = createEscalation(agentId, primaryTrigger.reason, {
    ...context,
    session_id: sessionId,
    all_triggers: triggers.map(t => ({ policy_id: t.policy.id, reason: t.reason })),
  }, primaryTrigger.policy.escalation_channel, primaryTrigger.policy.id, primaryTrigger.policy.assignee_id);

  return {
    escalation_needed: true,
    escalation,
    total_triggers: triggers.length,
    triggers: triggers.map(t => ({ policy_id: t.policy.id, reason: t.reason })),
  };
}

function createEscalation(agentId, reason, context = {}, channel = 'dashboard', policyId = null, assigneeId = null) {
  const db = getDb();
  const id = generateId();

  db.prepare(`INSERT INTO escalation_requests
    (id, policy_id, agent_id, session_id, trigger_reason, context, assigned_to)
    VALUES (?,?,?,?,?,?,?)`)
    .run(
      id,
      policyId,
      agentId,
      context.session_id || null,
      reason,
      JSON.stringify(context),
      assigneeId
    );

  logger.warn(`Escalation created for agent ${agentId}: ${reason} (channel: ${channel})`);

  const escalation = db.prepare('SELECT * FROM escalation_requests WHERE id = ?').get(id);

  // Simulate channel notification
  simulateChannelNotification(channel, escalation);

  return escalation;
}

function simulateChannelNotification(channel, escalation) {
  switch (channel) {
    case 'email':
      logger.info(`[ESCALATION-EMAIL] Sending email notification for escalation ${escalation.id}`);
      break;
    case 'slack':
      logger.info(`[ESCALATION-SLACK] Sending Slack notification for escalation ${escalation.id}`);
      break;
    case 'webhook':
      logger.info(`[ESCALATION-WEBHOOK] Triggering webhook for escalation ${escalation.id}`);
      break;
    case 'dashboard':
    default:
      logger.info(`[ESCALATION-DASHBOARD] Dashboard notification for escalation ${escalation.id}`);
      break;
  }
}

function acknowledgeEscalation(id, userId) {
  const db = getDb();
  const escalation = db.prepare('SELECT * FROM escalation_requests WHERE id = ?').get(id);
  if (!escalation) throw new Error('Escalation not found');
  if (escalation.status !== 'pending') throw new Error(`Cannot acknowledge escalation in "${escalation.status}" status`);

  db.prepare(`UPDATE escalation_requests SET status = 'acknowledged', assigned_to = ? WHERE id = ?`)
    .run(userId, id);

  logger.info(`Escalation ${id} acknowledged by ${userId}`);
  return db.prepare('SELECT * FROM escalation_requests WHERE id = ?').get(id);
}

function resolveEscalation(id, userId, resolution) {
  const db = getDb();
  const escalation = db.prepare('SELECT * FROM escalation_requests WHERE id = ?').get(id);
  if (!escalation) throw new Error('Escalation not found');
  if (escalation.status === 'resolved') throw new Error('Escalation already resolved');

  db.prepare(`UPDATE escalation_requests SET status = 'resolved', assigned_to = ?, resolution = ?, resolved_at = ? WHERE id = ?`)
    .run(userId, resolution, formatDate(), id);

  logger.info(`Escalation ${id} resolved by ${userId}: ${resolution}`);
  return db.prepare('SELECT * FROM escalation_requests WHERE id = ?').get(id);
}

function dismissEscalation(id, userId) {
  const db = getDb();
  const escalation = db.prepare('SELECT * FROM escalation_requests WHERE id = ?').get(id);
  if (!escalation) throw new Error('Escalation not found');

  db.prepare(`UPDATE escalation_requests SET status = 'dismissed', assigned_to = ?, resolution = 'Dismissed', resolved_at = ? WHERE id = ?`)
    .run(userId, formatDate(), id);

  logger.info(`Escalation ${id} dismissed by ${userId}`);
  return db.prepare('SELECT * FROM escalation_requests WHERE id = ?').get(id);
}

function getEscalationHistory(agentId, limit = 50) {
  const db = getDb();
  return db.prepare(
    'SELECT * FROM escalation_requests WHERE agent_id = ? ORDER BY created_at DESC LIMIT ?'
  ).all(agentId, limit).map(r => ({
    ...r,
    context: parseJsonSafe(r.context, {}),
  }));
}

function listEscalations(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM escalation_requests WHERE 1=1';
  const params = [];

  if (filters.status) {
    query += ' AND status = ?';
    params.push(filters.status);
  }
  if (filters.agent_id) {
    query += ' AND agent_id = ?';
    params.push(filters.agent_id);
  }
  if (filters.assigned_to) {
    query += ' AND assigned_to = ?';
    params.push(filters.assigned_to);
  }

  query += ' ORDER BY created_at DESC';
  const limit = parseInt(filters.limit) || 100;
  query += ' LIMIT ?';
  params.push(limit);

  return db.prepare(query).all(...params).map(r => ({
    ...r,
    context: parseJsonSafe(r.context, {}),
  }));
}

function getEscalationStats() {
  const db = getDb();
  const total = db.prepare('SELECT COUNT(*) as count FROM escalation_requests').get().count;
  const pending = db.prepare("SELECT COUNT(*) as count FROM escalation_requests WHERE status = 'pending'").get().count;
  const acknowledged = db.prepare("SELECT COUNT(*) as count FROM escalation_requests WHERE status = 'acknowledged'").get().count;
  const resolved = db.prepare("SELECT COUNT(*) as count FROM escalation_requests WHERE status = 'resolved'").get().count;
  const dismissed = db.prepare("SELECT COUNT(*) as count FROM escalation_requests WHERE status = 'dismissed'").get().count;

  return {
    total,
    pending,
    acknowledged,
    resolved,
    dismissed,
    resolution_rate: total > 0 ? ((resolved + dismissed) / total * 100).toFixed(1) + '%' : '0%',
  };
}

function updatePolicy(id, data) {
  const db = getDb();
  const policy = db.prepare('SELECT * FROM escalation_policies WHERE id = ?').get(id);
  if (!policy) throw new Error('Policy not found');

  const fields = [];
  const values = [];

  if (data.name !== undefined) { fields.push('name = ?'); values.push(data.name); }
  if (data.agent_id !== undefined) { fields.push('agent_id = ?'); values.push(data.agent_id); }
  if (data.trigger_type !== undefined) { fields.push('trigger_type = ?'); values.push(data.trigger_type); }
  if (data.trigger_value !== undefined) { fields.push('trigger_value = ?'); values.push(data.trigger_value); }
  if (data.escalation_channel !== undefined) { fields.push('escalation_channel = ?'); values.push(data.escalation_channel); }
  if (data.assignee_id !== undefined) { fields.push('assignee_id = ?'); values.push(data.assignee_id); }
  if (data.is_active !== undefined) { fields.push('is_active = ?'); values.push(data.is_active ? 1 : 0); }

  if (fields.length > 0) {
    values.push(id);
    db.prepare(`UPDATE escalation_policies SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    logger.info(`Updated escalation policy ${id}`);
  }

  return db.prepare('SELECT * FROM escalation_policies WHERE id = ?').get(id);
}

function deletePolicy(id) {
  const db = getDb();
  const policy = db.prepare('SELECT * FROM escalation_policies WHERE id = ?').get(id);
  if (!policy) throw new Error('Policy not found');
  db.prepare('DELETE FROM escalation_policies WHERE id = ?').run(id);
  logger.info(`Deleted escalation policy ${id}`);
  return { deleted: true, id };
}

module.exports = {
  initializeTable,
  createPolicy,
  listPolicies,
  updatePolicy,
  deletePolicy,
  checkEscalationNeeded,
  createEscalation,
  acknowledgeEscalation,
  resolveEscalation,
  dismissEscalation,
  getEscalationHistory,
  listEscalations,
  getEscalationStats,
};
