const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS agent_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  config TEXT NOT NULL,
  author_id TEXT,
  downloads INTEGER DEFAULT 0,
  rating REAL DEFAULT 0,
  is_official INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function createTemplate(data, userId) {
  const db = getDb(); const id = generateId(); const now = formatDate();
  db.prepare('INSERT INTO agent_templates (id, name, description, category, config, author_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, data.name, data.description || null, data.category || 'general', JSON.stringify(data.config), userId, now, now);
  logger.info(`Template created: ${id} - ${data.name}`);
  return getTemplate(id);
}

function getTemplate(id) {
  const t = getDb().prepare('SELECT * FROM agent_templates WHERE id = ?').get(id);
  if (!t) throw new NotFoundError('Template not found');
  t.config = parseJsonSafe(t.config);
  return t;
}

function listTemplates(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM agent_templates WHERE 1=1'; const params = [];
  if (filters.category) { query += ' AND category = ?'; params.push(filters.category); }
  if (filters.is_official) { query += ' AND is_official = 1'; }
  query += ' ORDER BY downloads DESC, rating DESC';
  const templates = db.prepare(query).all(...params);
  return templates.map(t => { t.config = parseJsonSafe(t.config); return t; });
}

function forkTemplate(templateId, userId) {
  const template = getTemplate(templateId);
  const db = getDb();
  db.prepare('UPDATE agent_templates SET downloads = downloads + 1 WHERE id = ?').run(templateId);
  const agentId = generateId(); const now = formatDate();
  const config = template.config;
  db.prepare('INSERT INTO agents (id, name, description, system_prompt, model_config, tools, status, owner_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(agentId, `Fork of ${template.name}`, template.description || '', config.system_prompt || '', JSON.stringify(config.model_config || {}), JSON.stringify(config.tools || []), 'draft', userId, now, now);
  logger.info(`Template ${templateId} forked as agent ${agentId}`);
  return { agentId, templateId, name: `Fork of ${template.name}` };
}

function seedTemplates() {
  const db = getDb();
  const count = db.prepare('SELECT COUNT(*) as c FROM agent_templates').get().c;
  if (count > 0) return;
  const templates = [
    { name: 'Customer Support Agent', description: 'Handle customer inquiries with empathy', category: 'support', config: { system_prompt: 'You are a helpful customer support agent. Be polite and accurate.', model_config: { temperature: 0.7, maxTokens: 1000 }, tools: ['web_search', 'knowledge_base'] } },
    { name: 'Code Assistant', description: 'Help with coding tasks and debugging', category: 'development', config: { system_prompt: 'You are an expert coding assistant. Provide clear, well-commented code.', model_config: { temperature: 0.3, maxTokens: 2000 }, tools: ['calculator', 'web_search'] } },
    { name: 'Data Analyst', description: 'Analyze data and generate insights', category: 'analytics', config: { system_prompt: 'You are a data analyst. Provide clear insights and visualizations.', model_config: { temperature: 0.5, maxTokens: 1500 }, tools: ['calculator', 'knowledge_base'] } },
    { name: 'Content Writer', description: 'Generate high-quality written content', category: 'content', config: { system_prompt: 'You are a skilled content writer. Create engaging, well-structured content.', model_config: { temperature: 0.8, maxTokens: 2000 }, tools: ['web_search'] } },
  ];
  templates.forEach(t => createTemplate({ ...t, author_id: 'system' }, 'system'));
  db.prepare('UPDATE agent_templates SET is_official = 1').run();
  logger.info(`Seeded ${templates.length} official templates`);
}

module.exports = { initializeTable, createTemplate, getTemplate, listTemplates, forkTemplate, seedTemplates };
