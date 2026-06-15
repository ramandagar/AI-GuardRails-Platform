const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_CONFIG = `CREATE TABLE IF NOT EXISTS sla_config (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL UNIQUE,
  availability_target REAL DEFAULT 99.9,
  response_time_p95_ms INTEGER DEFAULT 5000,
  error_rate_max REAL DEFAULT 1.0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_METRICS = `CREATE TABLE IF NOT EXISTS sla_metrics (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  availability REAL,
  response_time_p95_ms REAL,
  error_rate REAL,
  total_requests INTEGER DEFAULT 0,
  failed_requests INTEGER DEFAULT 0,
  breached INTEGER DEFAULT 0,
  breach_reasons TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_CONFIG); getDb().exec(CREATE_METRICS); }

function setSlaConfig(agentId, config) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM sla_config WHERE agent_id = ?').get(agentId);
  if (existing) {
    db.prepare('UPDATE sla_config SET availability_target = ?, response_time_p95_ms = ?, error_rate_max = ?, updated_at = datetime(\'now\') WHERE agent_id = ?')
      .run(config.availability_target || 99.9, config.response_time_p95_ms || 5000, config.error_rate_max || 1.0, agentId);
  } else {
    const id = generateId();
    db.prepare('INSERT INTO sla_config (id, agent_id, availability_target, response_time_p95_ms, error_rate_max) VALUES (?,?,?,?,?)')
      .run(id, agentId, config.availability_target || 99.9, config.response_time_p95_ms || 5000, config.error_rate_max || 1.0);
  }
  return getSlaConfig(agentId);
}

function getSlaConfig(agentId) {
  return getDb().prepare('SELECT * FROM sla_config WHERE agent_id = ?').get(agentId);
}

function checkSlaCompliance(agentId) {
  const db = getDb();
  const config = db.prepare('SELECT * FROM sla_config WHERE agent_id = ?').get(agentId);
  if (!config) return { configured: false };
  
  const stats = db.prepare(`SELECT 
    COUNT(*) as total,
    SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
    AVG(CASE WHEN completed_at IS NOT NULL THEN (julianday(completed_at) - julianday(started_at)) * 86400000 ELSE NULL END) as avg_response_ms
    FROM execution_sessions WHERE agent_id = ? AND started_at > datetime('now', '-30 days')`).get(agentId);
  
  const errorRate = stats.total > 0 ? (stats.failed / stats.total) * 100 : 0;
  const availability = stats.total > 0 ? ((stats.total - stats.failed) / stats.total) * 100 : 100;
  
  const breaches = [];
  if (availability < config.availability_target) breaches.push({ metric: 'availability', actual: availability, target: config.availability_target });
  if (errorRate > config.error_rate_max) breaches.push({ metric: 'error_rate', actual: errorRate, target: config.error_rate_max });
  
  return {
    configured: true,
    agent_id: agentId,
    period: '30 days',
    availability: Math.round(availability * 100) / 100,
    error_rate: Math.round(errorRate * 100) / 100,
    total_requests: stats.total,
    compliant: breaches.length === 0,
    breaches,
  };
}

module.exports = { initializeTable, setSlaConfig, getSlaConfig, checkSlaCompliance };
