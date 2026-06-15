const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS job_queue (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload TEXT,
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')),
  priority INTEGER DEFAULT 0,
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  result TEXT,
  error TEXT,
  scheduled_for TEXT DEFAULT (datetime('now')),
  started_at TEXT,
  completed_at TEXT,
  created_by TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function enqueueJob(type, payload, options = {}) {
  const db = getDb();
  const id = generateId();
  db.prepare(`INSERT INTO job_queue (id, type, payload, priority, max_attempts, scheduled_for, created_by, created_at)
    VALUES (?,?,?,?,?,?,?,datetime('now'))`).run(
    id, type, JSON.stringify(payload), options.priority || 0, options.maxAttempts || 3,
    options.scheduledFor || formatDate(), options.createdBy || null
  );
  logger.info(`Job enqueued: ${type} (${id})`);
  return { id, type, status: 'pending' };
}

function getNextJob(type = null) {
  const db = getDb();
  let query = "SELECT * FROM job_queue WHERE status = 'pending' AND scheduled_for <= ?";
  const params = [];
  params.push(formatDate());
  if (type) { query += ' AND type = ?'; params.push(type); }
  query += ' ORDER BY priority DESC, created_at ASC LIMIT 1';
  const job = db.prepare(query).get(...params);
  if (job) {
    db.prepare("UPDATE job_queue SET status = 'processing', started_at = datetime('now'), attempts = attempts + 1 WHERE id = ?").run(job.id);
    job.status = 'processing';
  }
  return job;
}

function completeJob(id, result) {
  const db = getDb();
  db.prepare("UPDATE job_queue SET status = 'completed', result = ?, completed_at = datetime('now') WHERE id = ?")
    .run(typeof result === 'string' ? result : JSON.stringify(result), id);
  return { id, status: 'completed' };
}

function failJob(id, error) {
  const db = getDb();
  const job = db.prepare('SELECT attempts, max_attempts FROM job_queue WHERE id = ?').get(id);
  if (job && job.attempts < job.max_attempts) {
    db.prepare("UPDATE job_queue SET status = 'pending', error = ? WHERE id = ?").run(error, id);
    return { id, status: 'retrying', attempts: job.attempts };
  }
  db.prepare("UPDATE job_queue SET status = 'failed', error = ?, completed_at = datetime('now') WHERE id = ?").run(error, id);
  return { id, status: 'failed' };
}

function listJobs(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM job_queue WHERE 1=1';
  const params = [];
  if (filters.status) { query += ' AND status = ?'; params.push(filters.status); }
  if (filters.type) { query += ' AND type = ?'; params.push(filters.type); }
  query += ' ORDER BY created_at DESC';
  if (filters.limit) { query += ' LIMIT ?'; params.push(filters.limit); }
  return db.prepare(query).all(...params);
}

function getJobStats() {
  const db = getDb();
  return db.prepare(`SELECT status, COUNT(*) as count FROM job_queue GROUP BY status`).all();
}

function cancelJob(id) {
  getDb().prepare("UPDATE job_queue SET status = 'cancelled' WHERE id = ? AND status IN ('pending', 'processing')").run(id);
  return { id, status: 'cancelled' };
}

module.exports = { initializeTable, enqueueJob, getNextJob, completeJob, failJob, listJobs, getJobStats, cancelJob };
