const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS cost_tracking (
  id TEXT PRIMARY KEY, agent_id TEXT, user_id TEXT, provider TEXT, model TEXT,
  input_tokens INTEGER DEFAULT 0, output_tokens INTEGER DEFAULT 0, cost_usd REAL DEFAULT 0,
  session_id TEXT, recorded_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function recordUsage(agentId, userId, provider, model, inputTokens, outputTokens, cost, sessionId) {
  const db = getDb();
  const id = generateId();
  db.prepare('INSERT INTO cost_tracking (id, agent_id, user_id, provider, model, input_tokens, output_tokens, cost_usd, session_id, recorded_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(id, agentId, userId, provider, model, inputTokens, outputTokens, cost, sessionId, formatDate());
  return { id, cost_usd: cost };
}

function getCostByAgent(agentId, days = 30) {
  return getDb().prepare(`SELECT agent_id, SUM(input_tokens) as total_input, SUM(output_tokens) as total_output, SUM(cost_usd) as total_cost, COUNT(*) as total_calls FROM cost_tracking WHERE agent_id = ? AND recorded_at > datetime('now', '-' || ? || ' days') GROUP BY agent_id`).get(agentId, days);
}

function getCostOverview(days = 30) {
  return getDb().prepare(`SELECT agent_id, SUM(cost_usd) as total_cost, SUM(input_tokens) as total_input, SUM(output_tokens) as total_output, COUNT(*) as total_calls FROM cost_tracking WHERE recorded_at > datetime('now', '-' || ? || ' days') GROUP BY agent_id ORDER BY total_cost DESC`).all(days);
}

function getCostByModel(days = 30) {
  return getDb().prepare(`SELECT model, SUM(cost_usd) as total_cost, COUNT(*) as total_calls FROM cost_tracking WHERE recorded_at > datetime('now', '-' || ? || ' days') GROUP BY model ORDER BY total_cost DESC`).all(days);
}

module.exports = { initializeTable, recordUsage, getCostByAgent, getCostOverview, getCostByModel };
