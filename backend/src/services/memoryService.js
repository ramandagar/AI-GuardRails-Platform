const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS agent_memory (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  session_id TEXT,
  memory_type TEXT NOT NULL CHECK(memory_type IN ('short_term', 'long_term', 'episodic', 'semantic')),
  content TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function addMemory(agentId, type, content, metadata = {}, sessionId = null) {
  const db = getDb();
  const id = generateId();
  db.prepare('INSERT INTO agent_memory (id, agent_id, session_id, memory_type, content, metadata, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, agentId, sessionId, type, content, JSON.stringify(metadata), formatDate());
  logger.info(`Memory added for agent ${agentId}: ${type}`);
  return { id, agent_id: agentId, memory_type: type, content };
}

function getMemories(agentId, filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM agent_memory WHERE agent_id = ?';
  const params = [agentId];
  if (filters.type) { query += ' AND memory_type = ?'; params.push(filters.type); }
  if (filters.sessionId) { query += ' AND session_id = ?'; params.push(filters.sessionId); }
  query += ' ORDER BY created_at DESC';
  if (filters.limit) { query += ' LIMIT ?'; params.push(filters.limit); }
  return db.prepare(query).all(...params);
}

function getRelevantMemories(agentId, query, limit = 10) {
  const memories = getMemories(agentId, { limit: 100 });
  const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  const scored = memories.map(m => {
    const contentWords = m.content.toLowerCase().split(/\s+/);
    const score = queryWords.reduce((acc, qw) => acc + contentWords.filter(cw => cw.includes(qw)).length, 0);
    return { ...m, relevanceScore: score };
  });
  return scored.filter(m => m.relevanceScore > 0).sort((a, b) => b.relevanceScore - a.relevanceScore).slice(0, limit);
}

function clearMemory(agentId, type = null) {
  const db = getDb();
  if (type) {
    db.prepare('DELETE FROM agent_memory WHERE agent_id = ? AND memory_type = ?').run(agentId, type);
  } else {
    db.prepare('DELETE FROM agent_memory WHERE agent_id = ?').run(agentId);
  }
  logger.info(`Memory cleared for agent ${agentId}${type ? ` type: ${type}` : ''}`);
}

function consolidateMemories(agentId) {
  const memories = getMemories(agentId, { type: 'short_term' });
  const groups = {};
  memories.forEach(m => {
    const key = m.content.slice(0, 50);
    if (!groups[key]) groups[key] = [];
    groups[key].push(m);
  });
  const consolidated = [];
  const db = getDb();
  for (const [key, group] of Object.entries(groups)) {
    if (group.length > 1) {
      const content = `Consolidated (${group.length} memories): ${group.map(m => m.content).join('. ')}`;
      addMemory(agentId, 'long_term', content, { consolidatedFrom: group.map(m => m.id) });
      group.forEach(m => db.prepare('DELETE FROM agent_memory WHERE id = ?').run(m.id));
      consolidated.push(content);
    }
  }
  logger.info(`Consolidated ${consolidated.length} memory groups for agent ${agentId}`);
  return consolidated;
}

module.exports = { initializeTable, addMemory, getMemories, getRelevantMemories, clearMemory, consolidateMemories };
