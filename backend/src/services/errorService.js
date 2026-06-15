const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS error_events (
  id TEXT PRIMARY KEY,
  agent_id TEXT,
  session_id TEXT,
  error_type TEXT NOT NULL,
  message TEXT NOT NULL,
  stack_trace TEXT,
  context TEXT,
  severity TEXT DEFAULT 'medium' CHECK(severity IN ('low', 'medium', 'high', 'critical')),
  resolved INTEGER DEFAULT 0,
  resolved_at TEXT,
  resolved_by TEXT,
  occurrence_count INTEGER DEFAULT 1,
  first_seen TEXT DEFAULT (datetime('now')),
  last_seen TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function logError(data) {
  const db = getDb();
  // Check for duplicate error (same type + message + agent)
  const existing = db.prepare(
    'SELECT id, occurrence_count FROM error_events WHERE error_type = ? AND message = ? AND (agent_id = ? OR (agent_id IS NULL AND ? IS NULL))'
  ).get(data.error_type, data.message, data.agent_id || null, data.agent_id || null);
  
  if (existing) {
    db.prepare('UPDATE error_events SET occurrence_count = occurrence_count + 1, last_seen = datetime(\'now\') WHERE id = ?').run(existing.id);
    return { id: existing.id, occurrence_count: existing.occurrence_count + 1, deduplicated: true };
  }
  
  const id = generateId();
  db.prepare(`INSERT INTO error_events (id, agent_id, session_id, error_type, message, stack_trace, context, severity, first_seen, last_seen)
    VALUES (?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))`).run(
    id, data.agent_id || null, data.session_id || null, data.error_type, data.message,
    data.stack_trace || null, data.context ? JSON.stringify(data.context) : null, data.severity || 'medium'
  );
  logger.info(`Error logged: ${data.error_type} - ${data.message}`);
  return { id, occurrence_count: 1 };
}

function getErrors(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM error_events WHERE 1=1';
  const params = [];
  if (filters.agent_id) { query += ' AND agent_id = ?'; params.push(filters.agent_id); }
  if (filters.severity) { query += ' AND severity = ?'; params.push(filters.severity); }
  if (filters.resolved !== undefined) { query += ' AND resolved = ?'; params.push(filters.resolved ? 1 : 0); }
  if (filters.error_type) { query += ' AND error_type = ?'; params.push(filters.error_type); }
  query += ' ORDER BY last_seen DESC';
  if (filters.limit) { query += ' LIMIT ?'; params.push(filters.limit); }
  return db.prepare(query).all(...params);
}

function resolveError(id, userId) {
  const db = getDb();
  db.prepare('UPDATE error_events SET resolved = 1, resolved_at = datetime(\'now\'), resolved_by = ? WHERE id = ?').run(userId, id);
  return { id, resolved: true };
}

function getErrorStats(agentId = null) {
  const db = getDb();
  let where = agentId ? 'WHERE agent_id = ?' : '';
  const params = agentId ? [agentId] : [];
  const stats = db.prepare(`SELECT 
    COUNT(*) as total_errors,
    SUM(CASE WHEN resolved = 0 THEN 1 ELSE 0 END) as unresolved,
    SUM(CASE WHEN severity = 'critical' AND resolved = 0 THEN 1 ELSE 0 END) as critical_unresolved,
    SUM(occurrence_count) as total_occurrences
    FROM error_events ${where}`).get(...params);
  const byType = db.prepare(`SELECT error_type, COUNT(*) as count, SUM(occurrence_count) as occurrences
    FROM error_events ${where} GROUP BY error_type ORDER BY count DESC`).all(...params);
  return { ...stats, by_type: byType };
}

module.exports = { initializeTable, logError, getErrors, resolveError, getErrorStats };
