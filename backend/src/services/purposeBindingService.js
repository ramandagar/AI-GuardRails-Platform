const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_PURPOSE_BINDINGS_TABLE = `CREATE TABLE IF NOT EXISTS purpose_bindings (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL UNIQUE,
  purpose_statement TEXT NOT NULL,
  purpose_embedding TEXT,
  allowed_tools TEXT,
  allowed_domains TEXT,
  scope_score REAL DEFAULT 1.0,
  drift_score REAL DEFAULT 0.0,
  last_checked TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_PURPOSE_VIOLATIONS_TABLE = `CREATE TABLE IF NOT EXISTS purpose_violations (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  binding_id TEXT,
  action_type TEXT,
  action_target TEXT,
  drift_score REAL,
  reason TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  const db = getDb();
  db.exec(CREATE_PURPOSE_BINDINGS_TABLE);
  db.exec(CREATE_PURPOSE_VIOLATIONS_TABLE);
  logger.info('Purpose binding tables initialized');
}

function setPurposeBinding(agentId, purpose, allowedTools = [], allowedDomains = []) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM purpose_bindings WHERE agent_id = ?').get(agentId);

  if (existing) {
    db.prepare(`UPDATE purpose_bindings SET
      purpose_statement = ?, allowed_tools = ?, allowed_domains = ?,
      drift_score = 0.0, last_checked = ?, updated_at = datetime('now')
      WHERE agent_id = ?`)
      .run(purpose, JSON.stringify(allowedTools), JSON.stringify(allowedDomains), formatDate(), agentId);
    logger.info(`Updated purpose binding for agent ${agentId}`);
    return db.prepare('SELECT * FROM purpose_bindings WHERE agent_id = ?').get(agentId);
  }

  const id = generateId();
  db.prepare(`INSERT INTO purpose_bindings
    (id, agent_id, purpose_statement, allowed_tools, allowed_domains, last_checked)
    VALUES (?,?,?,?,?,?)`)
    .run(id, agentId, purpose, JSON.stringify(allowedTools), JSON.stringify(allowedDomains), formatDate());
  logger.info(`Created purpose binding for agent ${agentId}`);
  return db.prepare('SELECT * FROM purpose_bindings WHERE id = ?').get(id);
}

function getPurposeBinding(agentId) {
  const db = getDb();
  const binding = db.prepare('SELECT * FROM purpose_bindings WHERE agent_id = ?').get(agentId);
  if (!binding) return null;
  return {
    ...binding,
    allowed_tools: parseJsonSafe(binding.allowed_tools, []),
    allowed_domains: parseJsonSafe(binding.allowed_domains, []),
  };
}

function checkPurposeCompliance(agentId, actionType, actionTarget, context = {}) {
  const binding = getPurposeBinding(agentId);
  if (!binding) {
    return { compliant: true, reason: 'No purpose binding found', drift_score: 0 };
  }

  const violations = [];
  let driftScore = 0;

  // Check tool usage against allowed tools
  if (actionType === 'tool_call' && binding.allowed_tools.length > 0) {
    const toolName = actionTarget || '';
    const isAllowed = binding.allowed_tools.some(t =>
      toolName.toLowerCase().includes(t.toLowerCase()) || t === '*'
    );
    if (!isAllowed) {
      violations.push(`Tool "${toolName}" is not in allowed tools list`);
      driftScore += 0.3;
    }
  }

  // Check domain access against allowed domains
  if ((actionType === 'url_access' || actionType === 'api_call') && binding.allowed_domains.length > 0) {
    const targetDomain = actionTarget || '';
    const isAllowed = binding.allowed_domains.some(d =>
      targetDomain.toLowerCase().includes(d.toLowerCase()) || d === '*'
    );
    if (!isAllowed) {
      violations.push(`Domain "${targetDomain}" is not in allowed domains list`);
      driftScore += 0.4;
    }
  }

  // Check purpose alignment using keyword matching
  const purposeKeywords = binding.purpose_statement.toLowerCase().split(/\s+/).filter(w => w.length > 3);
  const actionContext = `${actionType} ${actionTarget} ${context.description || ''}`.toLowerCase();
  const matchCount = purposeKeywords.filter(kw => actionContext.includes(kw)).length;
  const purposeAlignment = purposeKeywords.length > 0 ? matchCount / purposeKeywords.length : 1;

  if (purposeAlignment < 0.1 && purposeKeywords.length > 2) {
    violations.push('Action has low alignment with stated purpose');
    driftScore += 0.3;
  }

  driftScore = Math.min(driftScore, 1.0);
  const compliant = violations.length === 0;

  // Record violations
  if (!compliant) {
    const db = getDb();
    const violationId = generateId();
    db.prepare(`INSERT INTO purpose_violations
      (id, agent_id, binding_id, action_type, action_target, drift_score, reason)
      VALUES (?,?,?,?,?,?,?)`)
      .run(violationId, agentId, binding.id, actionType, actionTarget, driftScore, violations.join('; '));
    logger.warn(`Purpose violation for agent ${agentId}: ${violations.join('; ')}`);
  }

  // Update drift score
  updateDriftScore(agentId, driftScore);

  return {
    compliant,
    drift_score: driftScore,
    violations,
    purpose_alignment: purposeAlignment,
    binding_id: binding.id,
  };
}

function calculateDriftScore(agentId, recentActions = []) {
  const binding = getPurposeBinding(agentId);
  if (!binding || recentActions.length === 0) return 0;

  let totalDrift = 0;
  for (const action of recentActions) {
    const result = checkPurposeCompliance(agentId, action.type, action.target, action.context);
    totalDrift += result.drift_score;
  }

  const avgDrift = totalDrift / recentActions.length;
  updateDriftScore(agentId, avgDrift);
  return avgDrift;
}

function updateDriftScore(agentId, driftScore = null) {
  const db = getDb();
  if (driftScore !== null) {
    db.prepare(`UPDATE purpose_bindings SET drift_score = ?, last_checked = ?, updated_at = datetime('now') WHERE agent_id = ?`)
      .run(driftScore, formatDate(), agentId);
    return;
  }

  // Recalculate from recent violations
  const binding = db.prepare('SELECT id FROM purpose_bindings WHERE agent_id = ?').get(agentId);
  if (!binding) return;

  const recentViolations = db.prepare(
    `SELECT drift_score FROM purpose_violations WHERE agent_id = ? AND created_at > datetime('now', '-1 hour') ORDER BY created_at DESC LIMIT 10`
  ).all(agentId);

  if (recentViolations.length === 0) {
    db.prepare(`UPDATE purpose_bindings SET drift_score = 0, last_checked = ?, updated_at = datetime('now') WHERE agent_id = ?`)
      .run(formatDate(), agentId);
  } else {
    const avgDrift = recentViolations.reduce((sum, v) => sum + (v.drift_score || 0), 0) / recentViolations.length;
    db.prepare(`UPDATE purpose_bindings SET drift_score = ?, last_checked = ?, updated_at = datetime('now') WHERE agent_id = ?`)
      .run(avgDrift, formatDate(), agentId);
  }
}

function listViolations(agentId, limit = 50) {
  const db = getDb();
  return db.prepare(
    'SELECT * FROM purpose_violations WHERE agent_id = ? ORDER BY created_at DESC LIMIT ?'
  ).all(agentId, limit);
}

function listBindings(limit = 100) {
  const db = getDb();
  const bindings = db.prepare('SELECT * FROM purpose_bindings ORDER BY created_at DESC LIMIT ?').all(limit);
  return bindings.map(b => ({
    ...b,
    allowed_tools: parseJsonSafe(b.allowed_tools, []),
    allowed_domains: parseJsonSafe(b.allowed_domains, []),
  }));
}

function deleteBinding(agentId) {
  const db = getDb();
  const binding = db.prepare('SELECT id FROM purpose_bindings WHERE agent_id = ?').get(agentId);
  if (!binding) throw new Error('Purpose binding not found');
  db.prepare('DELETE FROM purpose_violations WHERE binding_id = ?').run(binding.id);
  db.prepare('DELETE FROM purpose_bindings WHERE agent_id = ?').run(agentId);
  logger.info(`Deleted purpose binding for agent ${agentId}`);
  return { deleted: true, agent_id: agentId };
}

module.exports = {
  initializeTable,
  setPurposeBinding,
  getPurposeBinding,
  checkPurposeCompliance,
  calculateDriftScore,
  updateDriftScore,
  listViolations,
  listBindings,
  deleteBinding,
};
