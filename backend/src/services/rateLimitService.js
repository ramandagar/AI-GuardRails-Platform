const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS agent_rate_limits (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL UNIQUE,
  max_per_minute INTEGER DEFAULT 60,
  max_per_hour INTEGER DEFAULT 1000,
  max_per_day INTEGER DEFAULT 10000,
  current_minute_count INTEGER DEFAULT 0,
  current_hour_count INTEGER DEFAULT 0,
  current_day_count INTEGER DEFAULT 0,
  window_start TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function checkRateLimit(agentId) {
  const db = getDb();
  let limit = db.prepare('SELECT * FROM agent_rate_limits WHERE agent_id = ?').get(agentId);
  if (!limit) {
    const id = generateId(); const now = formatDate();
    db.prepare('INSERT INTO agent_rate_limits (id, agent_id, window_start, created_at, updated_at) VALUES (?,?,?,?,?)').run(id, agentId, now, now, now);
    limit = db.prepare('SELECT * FROM agent_rate_limits WHERE agent_id = ?').get(agentId);
  }
  const now = new Date();
  const windowStart = new Date(limit.window_start);
  const minuteAgo = new Date(now - 60000);
  const hourAgo = new Date(now - 3600000);
  const dayAgo = new Date(now - 86400000);
  if (windowStart < minuteAgo) { limit.current_minute_count = 0; }
  if (windowStart < hourAgo) { limit.current_hour_count = 0; }
  if (windowStart < dayAgo) { limit.current_day_count = 0; }

  const allowed = limit.current_minute_count < limit.max_per_minute && limit.current_hour_count < limit.max_per_hour && limit.current_day_count < limit.max_per_day;
  return { allowed, remaining: { minute: limit.max_per_minute - limit.current_minute_count, hour: limit.max_per_hour - limit.current_hour_count, day: limit.max_per_day - limit.current_day_count } };
}

function incrementCount(agentId) {
  const db = getDb();
  db.prepare('UPDATE agent_rate_limits SET current_minute_count = current_minute_count + 1, current_hour_count = current_hour_count + 1, current_day_count = current_day_count + 1, window_start = ?, updated_at = ? WHERE agent_id = ?')
    .run(formatDate(), formatDate(), agentId);
}

function configureRateLimit(agentId, limits) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM agent_rate_limits WHERE agent_id = ?').get(agentId);
  if (existing) {
    db.prepare('UPDATE agent_rate_limits SET max_per_minute=?, max_per_hour=?, max_per_day=?, updated_at=? WHERE agent_id=?')
      .run(limits.max_per_minute || 60, limits.max_per_hour || 1000, limits.max_per_day || 10000, formatDate(), agentId);
  } else {
    const id = generateId();
    db.prepare('INSERT INTO agent_rate_limits (id, agent_id, max_per_minute, max_per_hour, max_per_day, window_start, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(id, agentId, limits.max_per_minute || 60, limits.max_per_hour || 1000, limits.max_per_day || 10000, formatDate(), formatDate(), formatDate());
  }
  return db.prepare('SELECT * FROM agent_rate_limits WHERE agent_id = ?').get(agentId);
}

module.exports = { initializeTable, checkRateLimit, incrementCount, configureRateLimit };
