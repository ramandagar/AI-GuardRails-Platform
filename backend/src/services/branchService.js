const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS conversation_branches (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  parent_step_id TEXT,
  parent_step_number INTEGER,
  branch_name TEXT,
  status TEXT DEFAULT 'active',
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function forkFromStep(sessionId, stepNumber, branchName) {
  const db = getDb();
  const session = db.prepare('SELECT * FROM execution_sessions WHERE id = ?').get(sessionId);
  if (!session) throw new NotFoundError('Session not found');
  const step = db.prepare('SELECT * FROM execution_steps WHERE session_id = ? AND step_number = ?').get(sessionId, stepNumber);
  if (!step) throw new NotFoundError('Step not found');
  const id = generateId();
  db.prepare('INSERT INTO conversation_branches (id, session_id, parent_step_id, parent_step_number, branch_name, created_at) VALUES (?,?,?,?,?,?)')
    .run(id, sessionId, step.id, stepNumber, branchName || `Branch from step ${stepNumber}`, formatDate());
  logger.info(`Branch created from session ${sessionId} at step ${stepNumber}`);
  return { id, session_id: sessionId, parent_step_number: stepNumber, branch_name: branchName };
}

function getBranches(sessionId) {
  return getDb().prepare('SELECT * FROM conversation_branches WHERE session_id = ? ORDER BY created_at DESC').all(sessionId);
}

function deleteBranch(branchId) {
  getDb().prepare('DELETE FROM conversation_branches WHERE id = ?').run(branchId);
  return { id: branchId, deleted: true };
}

module.exports = { initializeTable, forkFromStep, getBranches, deleteBranch };
