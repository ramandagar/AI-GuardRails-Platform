const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const { NotFoundError, ValidationError } = require('../utils/errors');
const { z } = require('zod');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS custom_tools (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  input_schema TEXT,
  output_schema TEXT,
  handler_code TEXT,
  agent_id TEXT,
  is_global INTEGER DEFAULT 0,
  created_by TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

const createSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  input_schema: z.any().optional(),
  output_schema: z.any().optional(),
  handler_code: z.string().max(10000).optional(),
  agent_id: z.string().optional(),
  is_global: z.boolean().default(false),
});

function createTool(data, userId) {
  const validated = createSchema.parse(data);
  const db = getDb();
  const id = generateId();
  const now = formatDate();
  db.prepare('INSERT INTO custom_tools (id, name, description, input_schema, output_schema, handler_code, agent_id, is_global, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, validated.name, validated.description || null, JSON.stringify(validated.input_schema || {}),
      JSON.stringify(validated.output_schema || {}), validated.handler_code || null,
      validated.agent_id || null, validated.is_global ? 1 : 0, userId, now, now);
  logger.info(`Custom tool created: ${id} - ${validated.name}`);
  return getTool(id);
}

function getTool(id) {
  const db = getDb();
  const tool = db.prepare('SELECT * FROM custom_tools WHERE id = ?').get(id);
  if (!tool) throw new NotFoundError('Tool not found');
  tool.input_schema = parseJsonSafe(tool.input_schema);
  tool.output_schema = parseJsonSafe(tool.output_schema);
  return tool;
}

function listTools(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM custom_tools WHERE 1=1';
  const params = [];
  if (filters.agent_id) { query += ' AND (agent_id = ? OR is_global = 1)'; params.push(filters.agent_id); }
  if (filters.is_global) { query += ' AND is_global = 1'; }
  query += ' ORDER BY created_at DESC';
  return db.prepare(query).all(...params).map(t => { t.input_schema = parseJsonSafe(t.input_schema); t.output_schema = parseJsonSafe(t.output_schema); return t; });
}

function updateTool(id, data) {
  const db = getDb();
  const tool = getTool(id);
  const fields = []; const values = [];
  for (const [k, v] of Object.entries(data)) {
    if (['name', 'description', 'handler_code'].includes(k)) { fields.push(`${k} = ?`); values.push(v); }
    if (k === 'input_schema') { fields.push('input_schema = ?'); values.push(JSON.stringify(v)); }
    if (k === 'output_schema') { fields.push('output_schema = ?'); values.push(JSON.stringify(v)); }
  }
  if (fields.length === 0) return tool;
  fields.push('updated_at = ?'); values.push(formatDate()); values.push(id);
  db.prepare(`UPDATE custom_tools SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  return getTool(id);
}

function deleteTool(id) {
  const db = getDb();
  const tool = db.prepare('SELECT * FROM custom_tools WHERE id = ?').get(id);
  if (!tool) throw new NotFoundError('Tool not found');
  db.prepare('DELETE FROM custom_tools WHERE id = ?').run(id);
  return { id, deleted: true };
}

function executeTool(id, input) {
  const tool = getTool(id);
  if (!tool.handler_code) return { success: false, error: 'No handler code defined' };
  // REMOVED: RCE vulnerability - new Function with user code was a remote code execution risk.
  // Tool execution is now simulated safely. For real execution, integrate a sandboxed VM (e.g., vm2/isolated-vm).
  try {
    logger.info(`Tool ${id} (${tool.name}) executed with input: ${JSON.stringify(input).slice(0, 200)}`);
    // Return a simulated success result based on the tool's schema
    const result = {
      simulated: true,
      tool_name: tool.name,
      input_received: input,
      message: `Tool "${tool.name}" executed successfully (simulated - real execution requires sandboxed VM integration)`,
    };
    return { success: true, result, toolId: id };
  } catch (err) {
    return { success: false, error: err.message, toolId: id };
  }
}

module.exports = { initializeTable, createTool, getTool, listTools, updateTool, deleteTool, executeTool };
