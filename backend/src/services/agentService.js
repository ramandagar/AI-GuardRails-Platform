const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { NotFoundError, ConflictError } = require('../utils/errors');
const { createNotification } = require('./notificationService');

const createAgentSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  system_prompt: z.string().max(10000).optional(),
  model_config: z.record(z.any()).optional(),
  tools: z.array(z.string()).optional(),
  status: z.enum(['draft', 'active', 'paused', 'archived']).default('draft'),
  owner_id: z.string().uuid().optional(),
});

const updateAgentSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  system_prompt: z.string().max(10000).optional(),
  model_config: z.record(z.any()).optional(),
  tools: z.array(z.string()).optional(),
  status: z.enum(['draft', 'active', 'paused', 'archived']).optional(),
});

function createAgent(data) {
  const validated = createAgentSchema.parse(data);
  const db = getDb();
  const id = generateId();
  const now = formatDate();

  const stmt = db.prepare(`
    INSERT INTO agents (id, name, description, system_prompt, model_config, tools, status, owner_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id,
    validated.name,
    validated.description || null,
    validated.system_prompt || null,
    validated.model_config ? JSON.stringify(validated.model_config) : null,
    validated.tools ? JSON.stringify(validated.tools) : null,
    validated.status,
    validated.owner_id || null,
    now,
    now
  );

  logger.info(`Agent created: ${id} - ${validated.name}`);
  return getAgentById(id);
}

function getAgentById(id) {
  const db = getDb();
  const agent = db.prepare(`
    SELECT a.*, u.name as owner_name, u.email as owner_email
    FROM agents a
    LEFT JOIN users u ON a.owner_id = u.id
    WHERE a.id = ?
  `).get(id);

  if (!agent) {
    throw new NotFoundError('Agent not found');
  }

  agent.model_config = parseJsonSafe(agent.model_config);
  agent.tools = parseJsonSafe(agent.tools, []);
  return agent;
}

function listAgents(filters = {}) {
  const db = getDb();
  const { status, owner_id, page = 1, perPage = 20 } = filters;

  let query = `
    SELECT a.*, u.name as owner_name, u.email as owner_email
    FROM agents a
    LEFT JOIN users u ON a.owner_id = u.id
    WHERE 1=1
  `;
  const params = [];

  if (status) {
    query += ' AND a.status = ?';
    params.push(status);
  }

  if (owner_id) {
    query += ' AND a.owner_id = ?';
    params.push(owner_id);
  }

  query += ' ORDER BY a.created_at DESC';

  const agents = db.prepare(query).all(...params);

  const total = agents.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const paginatedAgents = agents.slice(offset, offset + perPage);

  const enrichedAgents = paginatedAgents.map((agent) => {
    agent.model_config = parseJsonSafe(agent.model_config);
    agent.tools = parseJsonSafe(agent.tools, []);
    return agent;
  });

  return {
    data: enrichedAgents,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

function updateAgent(id, data) {
  const validated = updateAgentSchema.parse(data);
  const db = getDb();

  const existing = db.prepare('SELECT * FROM agents WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('Agent not found');
  }

  if (existing.status === 'archived') {
    throw new ConflictError('Cannot update an archived agent');
  }

  const fields = [];
  const values = [];

  for (const [key, value] of Object.entries(validated)) {
    if (value !== undefined) {
      if (key === 'model_config') {
        fields.push(`${key} = ?`);
        values.push(JSON.stringify(value));
      } else if (key === 'tools') {
        fields.push(`${key} = ?`);
        values.push(JSON.stringify(value));
      } else {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }
  }

  if (fields.length === 0) {
    return getAgentById(id);
  }

  fields.push('updated_at = ?');
  values.push(formatDate());
  values.push(id);

  const stmt = db.prepare(`UPDATE agents SET ${fields.join(', ')} WHERE id = ?`);
  stmt.run(...values);

  // Notify owner on status change
  if (validated.status && existing.status !== validated.status && existing.owner_id) {
    try {
      createNotification({ user_id: existing.owner_id, type: 'agent_status_changed', title: 'Agent Status Changed', message: `Agent ${existing.name} status changed from ${existing.status} to ${validated.status}`, resource_type: 'agent', resource_id: id });
    } catch (e) { logger.warn(`Failed to create agent status notification: ${e.message}`); }
  }

  logger.info(`Agent updated: ${id}`);
  return getAgentById(id);
}

function deleteAgent(id) {
  const db = getDb();

  const existing = db.prepare('SELECT * FROM agents WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('Agent not found');
  }

  const now = formatDate();
  db.prepare('UPDATE agents SET status = ?, updated_at = ? WHERE id = ?').run('archived', now, id);

  logger.info(`Agent soft-deleted (archived): ${id}`);
  return { id, status: 'archived' };
}

function getAgentTools(id) {
  const db = getDb();
  const agent = db.prepare('SELECT tools FROM agents WHERE id = ?').get(id);

  if (!agent) {
    throw new NotFoundError('Agent not found');
  }

  return parseJsonSafe(agent.tools, []);
}

module.exports = {
  createAgent,
  getAgentById,
  listAgents,
  updateAgent,
  deleteAgent,
  getAgentTools,
  createAgentSchema,
  updateAgentSchema,
};
