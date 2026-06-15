const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS agent_shares (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  shared_with_user_id TEXT NOT NULL,
  permission TEXT DEFAULT 'view' CHECK(permission IN ('view', 'edit', 'admin')),
  shared_by TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function shareAgent(agentId, userId, permission, sharedBy) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM agent_shares WHERE agent_id = ? AND shared_with_user_id = ?').get(agentId, userId);
  if (existing) {
    db.prepare('UPDATE agent_shares SET permission = ? WHERE id = ?').run(permission, existing.id);
    return { id: existing.id, updated: true };
  }
  const id = generateId();
  db.prepare('INSERT INTO agent_shares (id, agent_id, shared_with_user_id, permission, shared_by) VALUES (?,?,?,?,?)')
    .run(id, agentId, userId, permission, sharedBy);
  logger.info(`Agent ${agentId} shared with user ${userId} (${permission})`);
  return { id, agent_id: agentId, shared_with_user_id: userId, permission };
}

function getSharedAgents(userId) {
  return getDb().prepare(`SELECT s.*, a.name as agent_name, u.name as shared_by_name 
    FROM agent_shares s JOIN agents a ON s.agent_id = a.id JOIN users u ON s.shared_by = u.id 
    WHERE s.shared_with_user_id = ?`).all(userId);
}

function getAgentShares(agentId) {
  return getDb().prepare(`SELECT s.*, u.name as user_name, u.email as user_email 
    FROM agent_shares s JOIN users u ON s.shared_with_user_id = u.id WHERE s.agent_id = ?`).all(agentId);
}

function removeShare(agentId, userId) {
  getDb().prepare('DELETE FROM agent_shares WHERE agent_id = ? AND shared_with_user_id = ?').run(agentId, userId);
  return { removed: true };
}

function hasAccess(userId, agentId) {
  const db = getDb();
  const agent = db.prepare('SELECT owner_id FROM agents WHERE id = ?').get(agentId);
  if (agent && agent.owner_id === userId) return { access: true, permission: 'admin' };
  const share = db.prepare('SELECT permission FROM agent_shares WHERE agent_id = ? AND shared_with_user_id = ?').get(agentId, userId);
  return share ? { access: true, permission: share.permission } : { access: false };
}

module.exports = { initializeTable, shareAgent, getSharedAgents, getAgentShares, removeShare, hasAccess };
