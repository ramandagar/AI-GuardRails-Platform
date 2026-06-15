const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY, resource_type TEXT NOT NULL, resource_id TEXT NOT NULL, user_id TEXT NOT NULL,
  content TEXT NOT NULL, parent_id TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function addComment(data) {
  const db = getDb(); const id = generateId(); const now = formatDate();
  db.prepare('INSERT INTO comments (id, resource_type, resource_id, user_id, content, parent_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, data.resource_type, data.resource_id, data.user_id, data.content, data.parent_id || null, now, now);
  return db.prepare('SELECT c.*, u.name as user_name FROM comments c JOIN users u ON c.user_id = u.id WHERE c.id = ?').get(id);
}

function getComments(resourceType, resourceId) {
  return getDb().prepare('SELECT c.*, u.name as user_name FROM comments c JOIN users u ON c.user_id = u.id WHERE c.resource_type = ? AND c.resource_id = ? ORDER BY c.created_at ASC').all(resourceType, resourceId);
}

function deleteComment(id, userId) {
  const db = getDb();
  const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  if (!comment) throw new NotFoundError('Comment not found');
  if (comment.user_id !== userId) throw new NotFoundError('Not authorized');
  db.prepare('DELETE FROM comments WHERE id = ?').run(id);
  return { id, deleted: true };
}

module.exports = { initializeTable, addComment, getComments, deleteComment };
