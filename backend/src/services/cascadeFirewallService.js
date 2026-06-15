const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_CASCADE_RULES_TABLE = `CREATE TABLE IF NOT EXISTS cascade_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_agent_id TEXT,
  target_agent_id TEXT,
  max_failure_rate REAL DEFAULT 0.3,
  max_latency_ms INTEGER DEFAULT 30000,
  circuit_state TEXT DEFAULT 'closed' CHECK(circuit_state IN ('closed', 'open', 'half_open')),
  failure_count INTEGER DEFAULT 0,
  success_count INTEGER DEFAULT 0,
  last_failure_at TEXT,
  reset_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_CASCADE_EVENTS_TABLE = `CREATE TABLE IF NOT EXISTS cascade_events (
  id TEXT PRIMARY KEY,
  rule_id TEXT,
  event_type TEXT NOT NULL,
  source_agent_id TEXT,
  target_agent_id TEXT,
  details TEXT,
  severity TEXT DEFAULT 'medium',
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  const db = getDb();
  db.exec(CREATE_CASCADE_RULES_TABLE);
  db.exec(CREATE_CASCADE_EVENTS_TABLE);
  logger.info('Cascade firewall tables initialized');
}

function createCascadeRule(data) {
  const db = getDb();
  const id = generateId();

  db.prepare(`INSERT INTO cascade_rules
    (id, name, source_agent_id, target_agent_id, max_failure_rate, max_latency_ms)
    VALUES (?,?,?,?,?,?)`)
    .run(
      id,
      data.name,
      data.source_agent_id || null,
      data.target_agent_id || null,
      data.max_failure_rate || 0.3,
      data.max_latency_ms || 30000
    );

  logger.info(`Created cascade rule: ${data.name}`);
  return db.prepare('SELECT * FROM cascade_rules WHERE id = ?').get(id);
}

function getCascadeRules() {
  const db = getDb();
  return db.prepare('SELECT * FROM cascade_rules ORDER BY created_at DESC').all();
}

function checkCascadeRisk(sourceAgentId, targetAgentId) {
  const db = getDb();

  // Find matching rules
  const rules = db.prepare(
    `SELECT * FROM cascade_rules WHERE
      (source_agent_id = ? OR source_agent_id IS NULL) AND
      (target_agent_id = ? OR target_agent_id IS NULL)`
  ).all(sourceAgentId, targetAgentId);

  if (rules.length === 0) {
    return { allowed: true, risk_level: 'none', reason: 'No cascade rules match this interaction' };
  }

  for (const rule of rules) {
    // If circuit is open, block the request
    if (rule.circuit_state === 'open') {
      // Check if enough time has passed for half-open
      if (rule.last_failure_at) {
        const timeSinceFailure = Date.now() - new Date(rule.last_failure_at).getTime();
        if (timeSinceFailure > 60000) { // 1 minute cooldown
          db.prepare(`UPDATE cascade_rules SET circuit_state = 'half_open' WHERE id = ?`).run(rule.id);
          recordEvent(rule.id, 'half_open', sourceAgentId, targetAgentId, 'Circuit moved to half-open state', 'medium');
          return { allowed: true, risk_level: 'high', circuit_state: 'half_open', rule_id: rule.id, reason: 'Circuit in half-open state, allowing probe request' };
        }
      }
      recordEvent(rule.id, 'blocked', sourceAgentId, targetAgentId, 'Request blocked by open circuit breaker', 'critical');
      return { allowed: false, risk_level: 'critical', circuit_state: 'open', rule_id: rule.id, reason: 'Circuit breaker is open, request blocked' };
    }

    // Check failure rate
    const totalInteractions = rule.failure_count + rule.success_count;
    if (totalInteractions >= 5) { // Minimum sample size
      const failureRate = rule.failure_count / totalInteractions;
      if (failureRate > rule.max_failure_rate) {
        tripCircuitBreaker(rule.id);
        return { allowed: false, risk_level: 'critical', circuit_state: 'open', rule_id: rule.id, failure_rate: failureRate, reason: `Failure rate (${(failureRate * 100).toFixed(1)}%) exceeds threshold (${(rule.max_failure_rate * 100).toFixed(1)}%)` };
      }
    }
  }

  return { allowed: true, risk_level: 'low', rules_checked: rules.length };
}

function recordInteraction(sourceAgentId, targetAgentId, success, latencyMs = 0) {
  const db = getDb();

  const rules = db.prepare(
    `SELECT * FROM cascade_rules WHERE
      (source_agent_id = ? OR source_agent_id IS NULL) AND
      (target_agent_id = ? OR target_agent_id IS NULL)`
  ).all(sourceAgentId, targetAgentId);

  for (const rule of rules) {
    if (success) {
      db.prepare(`UPDATE cascade_rules SET success_count = success_count + 1 WHERE id = ?`).run(rule.id);

      // If half-open and success, reset to closed
      if (rule.circuit_state === 'half_open') {
        db.prepare(`UPDATE cascade_rules SET circuit_state = 'closed', failure_count = 0, success_count = 0, reset_at = ? WHERE id = ?`)
          .run(formatDate(), rule.id);
        recordEvent(rule.id, 'reset', sourceAgentId, targetAgentId, 'Circuit reset to closed after successful half-open probe', 'low');
        logger.info(`Cascade rule ${rule.id} circuit reset to closed`);
      }
    } else {
      db.prepare(`UPDATE cascade_rules SET failure_count = failure_count + 1, last_failure_at = ? WHERE id = ?`)
        .run(formatDate(), rule.id);
      recordEvent(rule.id, 'failure', sourceAgentId, targetAgentId, `Interaction failed (latency: ${latencyMs}ms)`, 'medium');
    }

    // Check latency threshold
    if (latencyMs > rule.max_latency_ms) {
      recordEvent(rule.id, 'latency_violation', sourceAgentId, targetAgentId,
        `Latency ${latencyMs}ms exceeds max ${rule.max_latency_ms}ms`, 'high');
    }
  }

  return { recorded: true, rules_updated: rules.length };
}

function tripCircuitBreaker(ruleId) {
  const db = getDb();
  const rule = db.prepare('SELECT * FROM cascade_rules WHERE id = ?').get(ruleId);
  if (!rule) throw new Error('Cascade rule not found');

  db.prepare(`UPDATE cascade_rules SET circuit_state = 'open', last_failure_at = ? WHERE id = ?`)
    .run(formatDate(), ruleId);

  recordEvent(ruleId, 'tripped', rule.source_agent_id, rule.target_agent_id, 'Circuit breaker tripped due to failure threshold exceeded', 'critical');
  logger.warn(`Cascade rule ${ruleId} circuit breaker TRIPPED`);

  return db.prepare('SELECT * FROM cascade_rules WHERE id = ?').get(ruleId);
}

function resetCircuitBreaker(ruleId) {
  const db = getDb();
  const rule = db.prepare('SELECT * FROM cascade_rules WHERE id = ?').get(ruleId);
  if (!rule) throw new Error('Cascade rule not found');

  db.prepare(`UPDATE cascade_rules SET circuit_state = 'closed', failure_count = 0, success_count = 0, reset_at = ? WHERE id = ?`)
    .run(formatDate(), ruleId);

  recordEvent(ruleId, 'manual_reset', rule.source_agent_id, rule.target_agent_id, 'Circuit breaker manually reset', 'low');
  logger.info(`Cascade rule ${ruleId} circuit breaker manually reset`);

  return db.prepare('SELECT * FROM cascade_rules WHERE id = ?').get(ruleId);
}

function recordEvent(ruleId, eventType, sourceAgentId, targetAgentId, details, severity = 'medium') {
  const db = getDb();
  const id = generateId();
  db.prepare(`INSERT INTO cascade_events (id, rule_id, event_type, source_agent_id, target_agent_id, details, severity) VALUES (?,?,?,?,?,?,?)`)
    .run(id, ruleId, eventType, sourceAgentId, targetAgentId, details, severity);
}

function getCascadeEvents(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM cascade_events WHERE 1=1';
  const params = [];

  if (filters.rule_id) {
    query += ' AND rule_id = ?';
    params.push(filters.rule_id);
  }
  if (filters.event_type) {
    query += ' AND event_type = ?';
    params.push(filters.event_type);
  }
  if (filters.severity) {
    query += ' AND severity = ?';
    params.push(filters.severity);
  }
  if (filters.source_agent_id) {
    query += ' AND source_agent_id = ?';
    params.push(filters.source_agent_id);
  }

  query += ' ORDER BY created_at DESC';
  const limit = parseInt(filters.limit) || 100;
  query += ' LIMIT ?';
  params.push(limit);

  return db.prepare(query).all(...params);
}

function deleteRule(ruleId) {
  const db = getDb();
  const rule = db.prepare('SELECT * FROM cascade_rules WHERE id = ?').get(ruleId);
  if (!rule) throw new Error('Cascade rule not found');
  db.prepare('DELETE FROM cascade_events WHERE rule_id = ?').run(ruleId);
  db.prepare('DELETE FROM cascade_rules WHERE id = ?').run(ruleId);
  logger.info(`Deleted cascade rule ${ruleId}`);
  return { deleted: true, id: ruleId };
}

module.exports = {
  initializeTable,
  createCascadeRule,
  getCascadeRules,
  checkCascadeRisk,
  recordInteraction,
  tripCircuitBreaker,
  resetCircuitBreaker,
  getCascadeEvents,
  deleteRule,
};
