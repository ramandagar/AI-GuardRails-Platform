const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS agent_health (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  status TEXT DEFAULT 'healthy',
  response_time_ms INTEGER,
  error_rate REAL DEFAULT 0,
  last_check_at TEXT,
  details TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

async function checkHealth(agentId) {
  const db = getDb();
  const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId);
  if (!agent) return { status: 'unknown', error: 'Agent not found' };

  const start = Date.now();
  let status = 'healthy';
  let responseTime = 0;
  let errorRate = 0;
  try {
    const recentSessions = db.prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) as failed FROM execution_sessions WHERE agent_id = ? AND started_at > datetime('now', '-1 hour')").get(agentId);
    responseTime = Date.now() - start;
    errorRate = recentSessions.total > 0 ? (recentSessions.failed / recentSessions.total) * 100 : 0;
    status = errorRate > 50 ? 'unhealthy' : errorRate > 20 ? 'degraded' : 'healthy';
  } catch (e) {
    status = 'error';
    responseTime = Date.now() - start;
  }

  const id = generateId();
  db.prepare('INSERT INTO agent_health (id, agent_id, status, response_time_ms, error_rate, last_check_at, details, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, agentId, status, responseTime, errorRate, formatDate(), JSON.stringify({ checkedAt: formatDate() }), formatDate());

  if (status === 'unhealthy') {
    db.prepare("UPDATE agents SET status = 'paused' WHERE id = ?").run(agentId);
    logger.warn(`Agent ${agentId} auto-paused due to unhealthy status`);
  }
  return { agent_id: agentId, status, response_time_ms: responseTime, error_rate: errorRate };
}

function getHealthHistory(agentId, limit = 50) {
  return getDb().prepare('SELECT * FROM agent_health WHERE agent_id = ? ORDER BY created_at DESC LIMIT ?').all(agentId, limit);
}

function getLatestHealth(agentId) {
  return getDb().prepare('SELECT * FROM agent_health WHERE agent_id = ? ORDER BY created_at DESC LIMIT 1').get(agentId);
}

module.exports = { initializeTable, checkHealth, getHealthHistory, getLatestHealth };
