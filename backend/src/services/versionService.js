const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS agent_versions (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  config_snapshot TEXT NOT NULL,
  change_description TEXT,
  created_by TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function saveVersion(agentId, description, userId) {
  const db = getDb();
  const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId);
  if (!agent) throw new NotFoundError('Agent not found');
  const maxVer = db.prepare('SELECT MAX(version_number) as max FROM agent_versions WHERE agent_id = ?').get(agentId);
  const version = (maxVer?.max || 0) + 1;
  const snapshot = { name: agent.name, description: agent.description, system_prompt: agent.system_prompt, model_config: parseJsonSafe(agent.model_config), tools: parseJsonSafe(agent.tools), status: agent.status };
  const id = generateId();
  db.prepare('INSERT INTO agent_versions (id, agent_id, version_number, config_snapshot, change_description, created_by, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, agentId, version, JSON.stringify(snapshot), description || null, userId, formatDate());
  logger.info(`Version ${version} saved for agent ${agentId}`);
  return { id, version_number: version, agent_id: agentId };
}

function getVersions(agentId) {
  const db = getDb();
  return db.prepare('SELECT * FROM agent_versions WHERE agent_id = ? ORDER BY version_number DESC').all(agentId)
    .map(v => ({ ...v, config_snapshot: parseJsonSafe(v.config_snapshot) }));
}

function getVersion(agentId, versionNumber) {
  const v = getDb().prepare('SELECT * FROM agent_versions WHERE agent_id = ? AND version_number = ?').get(agentId, versionNumber);
  if (!v) throw new NotFoundError('Version not found');
  v.config_snapshot = parseJsonSafe(v.config_snapshot);
  return v;
}

function rollbackToVersion(agentId, versionNumber, userId) {
  const version = getVersion(agentId, versionNumber);
  const db = getDb();
  const s = version.config_snapshot;
  db.prepare('UPDATE agents SET name=?, description=?, system_prompt=?, model_config=?, tools=?, status=?, updated_at=? WHERE id=?')
    .run(s.name, s.description, s.system_prompt, JSON.stringify(s.model_config), JSON.stringify(s.tools), s.status, formatDate(), agentId);
  saveVersion(agentId, `Rollback to version ${versionNumber}`, userId);
  logger.info(`Agent ${agentId} rolled back to version ${versionNumber}`);
  return { success: true, version: versionNumber };
}

function diffVersions(agentId, v1, v2) {
  const ver1 = getVersion(agentId, v1);
  const ver2 = getVersion(agentId, v2);
  const s1 = ver1.config_snapshot;
  const s2 = ver2.config_snapshot;
  const changes = {};
  for (const key of Object.keys(s1)) {
    if (JSON.stringify(s1[key]) !== JSON.stringify(s2[key])) {
      changes[key] = { from: s1[key], to: s2[key] };
    }
  }
  return { version1: v1, version2: v2, changes, changedFields: Object.keys(changes) };
}

module.exports = { initializeTable, saveVersion, getVersions, getVersion, rollbackToVersion, diffVersions };
