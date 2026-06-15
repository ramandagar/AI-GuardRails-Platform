const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

const CREATE_ENV = `CREATE TABLE IF NOT EXISTS environments (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT DEFAULT 'development', config TEXT, created_at TEXT DEFAULT (datetime('now'))
)`;
const CREATE_DEP = `CREATE TABLE IF NOT EXISTS deployments (
  id TEXT PRIMARY KEY, agent_id TEXT NOT NULL, from_env TEXT, to_env TEXT, status TEXT DEFAULT 'pending',
  config_snapshot TEXT, deployed_by TEXT, deployed_at TEXT, rollback_data TEXT
)`;
const CREATE_FLAGS = `CREATE TABLE IF NOT EXISTS feature_flags (
  id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, description TEXT, enabled INTEGER DEFAULT 1,
  target_roles TEXT, target_users TEXT, created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_ENV); getDb().exec(CREATE_DEP); getDb().exec(CREATE_FLAGS); }

function createEnvironment(data) {
  const db = getDb(); const id = generateId();
  db.prepare('INSERT INTO environments (id, name, type, config, created_at) VALUES (?,?,?,?,?)').run(id, data.name, data.type || 'development', JSON.stringify(data.config || {}), formatDate());
  return { id, name: data.name, type: data.type };
}

function listEnvironments() { return getDb().prepare('SELECT * FROM environments ORDER BY created_at').all(); }

function promoteDeployment(agentId, fromEnv, toEnv, userId) {
  const db = getDb(); const id = generateId();
  const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId);
  if (!agent) throw new NotFoundError('Agent not found');
  const snapshot = { system_prompt: agent.system_prompt, model_config: parseJsonSafe(agent.model_config), tools: parseJsonSafe(agent.tools) };
  db.prepare('INSERT INTO deployments (id, agent_id, from_env, to_env, status, config_snapshot, deployed_by, deployed_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, agentId, fromEnv, toEnv, 'completed', JSON.stringify(snapshot), userId, formatDate());
  logger.info(`Agent ${agentId} promoted from ${fromEnv} to ${toEnv}`);
  return { id, agent_id: agentId, from: fromEnv, to: toEnv, status: 'completed' };
}

function getDeploymentHistory(agentId) {
  return getDb().prepare('SELECT * FROM deployments WHERE agent_id = ? ORDER BY deployed_at DESC').all(agentId);
}

function createFeatureFlag(data) {
  const db = getDb(); const id = generateId();
  db.prepare('INSERT INTO feature_flags (id, key, description, enabled, target_roles, target_users, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, data.key, data.description || null, data.enabled !== false ? 1 : 0, JSON.stringify(data.target_roles || []), JSON.stringify(data.target_users || []), formatDate());
  return { id, key: data.key, enabled: data.enabled !== false };
}

function listFeatureFlags() { return getDb().prepare('SELECT * FROM feature_flags ORDER BY created_at').all().map(f => { f.target_roles = parseJsonSafe(f.target_roles); f.target_users = parseJsonSafe(f.target_users); return f; }); }

function toggleFeatureFlag(id, enabled) {
  getDb().prepare('UPDATE feature_flags SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, id);
  return { id, enabled };
}

function isFeatureEnabled(key, user) {
  const flag = getDb().prepare('SELECT * FROM feature_flags WHERE key = ?').get(key);
  if (!flag || !flag.enabled) return false;
  const roles = parseJsonSafe(flag.target_roles);
  const users = parseJsonSafe(flag.target_users);
  if (roles.length === 0 && users.length === 0) return true;
  if (users.includes(user?.id)) return true;
  if (roles.includes(user?.role)) return true;
  return false;
}

module.exports = { initializeTable, createEnvironment, listEnvironments, promoteDeployment, getDeploymentHistory, createFeatureFlag, listFeatureFlags, toggleFeatureFlag, isFeatureEnabled };
