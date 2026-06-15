const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  steps TEXT NOT NULL,
  trigger_type TEXT DEFAULT 'manual' CHECK(trigger_type IN ('manual', 'schedule', 'event', 'webhook')),
  trigger_config TEXT,
  status TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'active', 'paused', 'archived')),
  created_by TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_RUNS = `CREATE TABLE IF NOT EXISTS workflow_runs (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL,
  status TEXT DEFAULT 'running' CHECK(status IN ('running', 'completed', 'failed', 'cancelled')),
  input TEXT,
  output TEXT,
  step_results TEXT,
  started_at TEXT DEFAULT (datetime('now')),
  completed_at TEXT
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); getDb().exec(CREATE_RUNS); }

function createWorkflow(data, userId) {
  const db = getDb();
  const id = generateId();
  const now = formatDate();
  db.prepare(`INSERT INTO workflows (id, name, description, steps, trigger_type, trigger_config, status, created_by, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(
    id, data.name, data.description || null, JSON.stringify(data.steps), data.trigger_type || 'manual',
    data.trigger_config ? JSON.stringify(data.trigger_config) : null, data.status || 'draft', userId, now, now
  );
  return getWorkflow(id);
}

function getWorkflow(id) {
  const wf = getDb().prepare('SELECT * FROM workflows WHERE id = ?').get(id);
  if (wf) { wf.steps = parseJsonSafe(wf.steps); wf.trigger_config = parseJsonSafe(wf.trigger_config); }
  return wf;
}

function listWorkflows(userId) {
  return getDb().prepare('SELECT * FROM workflows WHERE created_by = ? ORDER BY created_at DESC').all(userId).map(w => {
    w.steps = parseJsonSafe(w.steps); w.trigger_config = parseJsonSafe(w.trigger_config); return w;
  });
}

function updateWorkflow(id, data) {
  const db = getDb();
  const fields = []; const params = [];
  if (data.name) { fields.push('name = ?'); params.push(data.name); }
  if (data.description !== undefined) { fields.push('description = ?'); params.push(data.description); }
  if (data.steps) { fields.push('steps = ?'); params.push(JSON.stringify(data.steps)); }
  if (data.status) { fields.push('status = ?'); params.push(data.status); }
  fields.push("updated_at = datetime('now')");
  params.push(id);
  db.prepare(`UPDATE workflows SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  return getWorkflow(id);
}

function deleteWorkflow(id) {
  getDb().prepare('DELETE FROM workflow_runs WHERE workflow_id = ?').run(id);
  getDb().prepare('DELETE FROM workflows WHERE id = ?').run(id);
  return { id, deleted: true };
}

function startRun(workflowId, input) {
  const db = getDb();
  const id = generateId();
  db.prepare('INSERT INTO workflow_runs (id, workflow_id, input, status) VALUES (?,?,?,?)')
    .run(id, workflowId, input ? JSON.stringify(input) : null, 'running');
  logger.info(`Workflow run started: ${workflowId} -> ${id}`);
  return { id, workflow_id: workflowId, status: 'running' };
}

function completeRun(id, output) {
  getDb().prepare("UPDATE workflow_runs SET status = 'completed', output = ?, completed_at = datetime('now') WHERE id = ?")
    .run(typeof output === 'string' ? output : JSON.stringify(output), id);
  return { id, status: 'completed' };
}

function failRun(id, error) {
  getDb().prepare("UPDATE workflow_runs SET status = 'failed', output = ?, completed_at = datetime('now') WHERE id = ?")
    .run(error, id);
  return { id, status: 'failed' };
}

function getRunHistory(workflowId) {
  return getDb().prepare('SELECT * FROM workflow_runs WHERE workflow_id = ? ORDER BY started_at DESC').all(workflowId);
}

module.exports = { initializeTable, createWorkflow, getWorkflow, listWorkflows, updateWorkflow, deleteWorkflow, startRun, completeRun, failRun, getRunHistory };
