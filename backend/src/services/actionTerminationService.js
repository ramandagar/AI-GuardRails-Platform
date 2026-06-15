const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_INTERCEPTS_TABLE = `CREATE TABLE IF NOT EXISTS action_intercepts (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  session_id TEXT,
  action_type TEXT NOT NULL,
  action_target TEXT,
  action_payload TEXT,
  decision TEXT NOT NULL CHECK(decision IN ('allowed', 'blocked', 'escalated', 'pending')),
  reason TEXT,
  decided_by TEXT,
  decided_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_BREAKERS_TABLE = `CREATE TABLE IF NOT EXISTS circuit_breakers (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  threshold REAL DEFAULT 0.7,
  status TEXT DEFAULT 'closed' CHECK(status IN ('closed', 'open', 'half_open')),
  failure_count INTEGER DEFAULT 0,
  last_failure_at TEXT,
  reset_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

const DANGEROUS_ACTIONS = {
  'file_delete': { risk: 0.9, block: false },
  'file_write': { risk: 0.6, block: false },
  'database_drop': { risk: 1.0, block: true },
  'database_truncate': { risk: 0.95, block: true },
  'shell_command': { risk: 0.8, block: false },
  'network_request': { risk: 0.5, block: false },
  'email_send': { risk: 0.7, block: false },
  'payment_execute': { risk: 0.95, block: true },
  'user_delete': { risk: 1.0, block: true },
  'permission_change': { risk: 0.85, block: false },
  'config_change': { risk: 0.7, block: false },
};

function initializeTable() {
  const db = getDb();
  db.exec(CREATE_INTERCEPTS_TABLE);
  db.exec(CREATE_BREAKERS_TABLE);
}

function evaluateAction(agentId, actionType, actionTarget, payload) {
  const db = getDb();

  // Check circuit breaker
  const breaker = db.prepare('SELECT * FROM circuit_breakers WHERE agent_id = ? AND action_type = ?').get(agentId, actionType);
  if (breaker && breaker.status === 'open') {
    return { decision: 'blocked', reason: `Circuit breaker OPEN for ${actionType} (failures: ${breaker.failure_count})`, decided_by: 'circuit_breaker' };
  }

  // Check risk profile
  const riskProfile = DANGEROUS_ACTIONS[actionType];
  if (riskProfile && riskProfile.block) {
    return { decision: 'blocked', reason: `Action type '${actionType}' is inherently dangerous (risk: ${riskProfile.risk})`, decided_by: 'policy_engine' };
  }

  // Check payload for dangerous patterns
  if (payload) {
    const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const dangerousPatterns = [
      { pattern: /rm\s+-rf|DROP\s+TABLE|DELETE\s+FROM|TRUNCATE/i, reason: 'Destructive command detected in payload' },
      { pattern: /\/etc\/passwd|\/etc\/shadow|\.ssh\//i, reason: 'Sensitive file access detected' },
      { pattern: /sudo|chmod\s+777|chown\s+root/i, reason: 'Privilege escalation detected' },
      { pattern: /curl.*\|.*sh|wget.*\|.*bash|eval\(/i, reason: 'Remote code execution detected' },
    ];
    for (const p of dangerousPatterns) {
      if (p.pattern.test(payloadStr)) {
        return { decision: 'blocked', reason: p.reason, decided_by: 'payload_inspector' };
      }
    }
  }

  // Risk scoring
  const riskScore = riskProfile ? riskProfile.risk : 0.3;
  const breakerThreshold = breaker ? breaker.threshold : 0.7;

  if (riskScore >= breakerThreshold) {
    return { decision: 'escalated', reason: `Risk score ${riskScore} exceeds threshold ${breakerThreshold}`, decided_by: 'risk_scorer' };
  }

  if (breaker && breaker.status === 'half_open') {
    return { decision: 'escalated', reason: 'Circuit breaker half-open, requiring manual approval', decided_by: 'circuit_breaker' };
  }

  return { decision: 'allowed', reason: `Risk score ${riskScore} within acceptable limits`, decided_by: 'policy_engine' };
}

function interceptAction(agentId, actionType, actionTarget, payload = null) {
  const db = getDb();
  const id = generateId();
  const sessionId = null;

  const evaluation = evaluateAction(agentId, actionType, actionTarget, payload);

  db.prepare(`INSERT INTO action_intercepts (id, agent_id, session_id, action_type, action_target, action_payload, decision, reason, decided_by, decided_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(id, agentId, sessionId, actionType, actionTarget, payload ? JSON.stringify(payload) : null, evaluation.decision, evaluation.reason, evaluation.decided_by, formatDate());

  if (evaluation.decision === 'blocked') {
    logger.warn(`Action BLOCKED for agent ${agentId}: ${actionType} on ${actionTarget} — ${evaluation.reason}`);
    // Update circuit breaker failure count
    const breaker = db.prepare('SELECT * FROM circuit_breakers WHERE agent_id = ? AND action_type = ?').get(agentId, actionType);
    if (breaker) {
      const newCount = breaker.failure_count + 1;
      db.prepare('UPDATE circuit_breakers SET failure_count = ?, last_failure_at = ? WHERE id = ?').run(newCount, formatDate(), breaker.id);
      if (newCount >= 5) {
        db.prepare("UPDATE circuit_breakers SET status = 'open' WHERE id = ?").run(breaker.id);
        logger.warn(`Circuit breaker TRIPPED for agent ${agentId} action ${actionType}`);
      }
    }
  }

  return { id, ...evaluation, action_type: actionType, action_target: actionTarget, agent_id: agentId };
}

function createCircuitBreaker(agentId, actionType, threshold = 0.7) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM circuit_breakers WHERE agent_id = ? AND action_type = ?').get(agentId, actionType);
  if (existing) throw new Error(`Circuit breaker already exists for agent ${agentId} action ${actionType}`);

  const id = generateId();
  db.prepare('INSERT INTO circuit_breakers (id, agent_id, action_type, threshold) VALUES (?,?,?,?)')
    .run(id, agentId, actionType, threshold);
  logger.info(`Circuit breaker created for agent ${agentId} action ${actionType} threshold ${threshold}`);
  return { id, agent_id: agentId, action_type: actionType, threshold, status: 'closed' };
}

function tripCircuitBreaker(id) {
  const db = getDb();
  const breaker = db.prepare('SELECT * FROM circuit_breakers WHERE id = ?').get(id);
  if (!breaker) throw new Error('Circuit breaker not found');

  db.prepare("UPDATE circuit_breakers SET status = 'open', failure_count = failure_count + 1, last_failure_at = ? WHERE id = ?")
    .run(formatDate(), id);
  logger.warn(`Circuit breaker ${id} manually tripped`);
  return { ...breaker, status: 'open' };
}

function resetCircuitBreaker(id) {
  const db = getDb();
  const breaker = db.prepare('SELECT * FROM circuit_breakers WHERE id = ?').get(id);
  if (!breaker) throw new Error('Circuit breaker not found');

  db.prepare("UPDATE circuit_breakers SET status = 'closed', failure_count = 0, reset_at = ? WHERE id = ?")
    .run(formatDate(), id);
  logger.info(`Circuit breaker ${id} reset`);
  return { ...breaker, status: 'closed', failure_count: 0 };
}

function getInterceptHistory(agentId, filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM action_intercepts WHERE 1=1';
  const params = [];

  if (agentId) { query += ' AND agent_id = ?'; params.push(agentId); }
  if (filters.decision) { query += ' AND decision = ?'; params.push(filters.decision); }
  if (filters.actionType) { query += ' AND action_type = ?'; params.push(filters.actionType); }

  query += ' ORDER BY created_at DESC';
  const limit = parseInt(filters.limit) || 100;
  query += ' LIMIT ?';
  params.push(limit);

  return db.prepare(query).all(...params);
}

function getCircuitBreakerStatus(agentId) {
  const db = getDb();
  if (agentId) {
    return db.prepare('SELECT * FROM circuit_breakers WHERE agent_id = ?').all(agentId);
  }
  return db.prepare('SELECT * FROM circuit_breakers ORDER BY created_at DESC').all();
}

module.exports = { initializeTable, interceptAction, createCircuitBreaker, tripCircuitBreaker, resetCircuitBreaker, getInterceptHistory, getCircuitBreakerStatus };
