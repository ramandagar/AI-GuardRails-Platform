const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS latency_metrics (
  id TEXT PRIMARY KEY,
  agent_id TEXT,
  session_id TEXT,
  operation TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  status TEXT DEFAULT 'success',
  metadata TEXT,
  recorded_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function recordLatency(data) {
  const db = getDb();
  const id = generateId();
  db.prepare(`INSERT INTO latency_metrics (id, agent_id, session_id, operation, duration_ms, status, metadata, recorded_at)
    VALUES (?,?,?,?,?,?,?,datetime('now'))`).run(
    id, data.agent_id || null, data.session_id || null, data.operation, data.duration_ms,
    data.status || 'success', data.metadata ? JSON.stringify(data.metadata) : null
  );
  return { id, duration_ms: data.duration_ms };
}

function getLatencyStats(agentId, operation = null, hours = 24) {
  const db = getDb();
  let query = `SELECT 
    operation,
    COUNT(*) as total_requests,
    AVG(duration_ms) as avg_ms,
    MIN(duration_ms) as min_ms,
    MAX(duration_ms) as max_ms,
    SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as errors
    FROM latency_metrics WHERE recorded_at > datetime('now', '-' || ? || ' hours')`;
  const params = [hours];
  if (agentId) { query += ' AND agent_id = ?'; params.push(agentId); }
  if (operation) { query += ' AND operation = ?'; params.push(operation); }
  query += ' GROUP BY operation ORDER BY total_requests DESC';
  return db.prepare(query).all(...params);
}

function getPercentiles(agentId, operation, hours = 24) {
  const db = getDb();
  const durations = db.prepare(`SELECT duration_ms FROM latency_metrics 
    WHERE operation = ? AND recorded_at > datetime('now', '-' || ? || ' hours')
    ${agentId ? 'AND agent_id = ?' : ''} ORDER BY duration_ms ASC`)
    .all(...(agentId ? [operation, hours, agentId] : [operation, hours]))
    .map(r => r.duration_ms);
  
  if (durations.length === 0) return { p50: 0, p90: 0, p95: 0, p99: 0 };
  const pct = (p) => durations[Math.floor(durations.length * p)] || durations[durations.length - 1];
  return { p50: pct(0.5), p90: pct(0.9), p95: pct(0.95), p99: pct(0.99), count: durations.length };
}

module.exports = { initializeTable, recordLatency, getLatencyStats, getPercentiles };
