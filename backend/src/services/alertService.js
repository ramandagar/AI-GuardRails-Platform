const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_RULES = `CREATE TABLE IF NOT EXISTS alert_rules (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, metric_type TEXT, condition TEXT, threshold REAL,
  agent_id TEXT, is_active INTEGER DEFAULT 1, last_triggered TEXT, created_at TEXT DEFAULT (datetime('now'))
)`;
const CREATE_EVENTS = `CREATE TABLE IF NOT EXISTS alert_events (
  id TEXT PRIMARY KEY, rule_id TEXT, message TEXT, severity TEXT DEFAULT 'medium',
  acknowledged INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_RULES); getDb().exec(CREATE_EVENTS); }

function createAlertRule(data) {
  const db = getDb(); const id = generateId();
  db.prepare('INSERT INTO alert_rules (id, name, metric_type, condition, threshold, agent_id, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, data.name, data.metric_type, data.condition, data.threshold, data.agent_id || null, formatDate());
  return db.prepare('SELECT * FROM alert_rules WHERE id = ?').get(id);
}

function listAlertRules() { return getDb().prepare('SELECT * FROM alert_rules ORDER BY created_at DESC').all(); }

function toggleAlertRule(id, isActive) {
  getDb().prepare('UPDATE alert_rules SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
  return { id, is_active: isActive };
}

function createAlertEvent(ruleId, message, severity) {
  const id = generateId();
  getDb().prepare('INSERT INTO alert_events (id, rule_id, message, severity, created_at) VALUES (?,?,?,?,?)').run(id, ruleId, message, severity, formatDate());
  getDb().prepare('UPDATE alert_rules SET last_triggered = ? WHERE id = ?').run(formatDate(), ruleId);
  return { id, ruleId, message, severity };
}

function getAlertEvents(filters = {}) {
  let query = 'SELECT ae.*, ar.name as rule_name FROM alert_events ae JOIN alert_rules ar ON ae.rule_id = ar.id WHERE 1=1';
  const params = [];
  if (filters.acknowledged !== undefined) { query += ' AND ae.acknowledged = ?'; params.push(filters.acknowledged ? 1 : 0); }
  query += ' ORDER BY ae.created_at DESC';
  return getDb().prepare(query).all(...params);
}

function acknowledgeAlert(id) {
  getDb().prepare('UPDATE alert_events SET acknowledged = 1 WHERE id = ?').run(id);
  return { id, acknowledged: true };
}

module.exports = { initializeTable, createAlertRule, listAlertRules, toggleAlertRule, createAlertEvent, getAlertEvents, acknowledgeAlert };
