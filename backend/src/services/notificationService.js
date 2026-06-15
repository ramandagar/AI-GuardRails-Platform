const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, title TEXT, message TEXT,
  read INTEGER DEFAULT 0, resource_type TEXT, resource_id TEXT, created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function createNotification(data) {
  const db = getDb(); const id = generateId();
  db.prepare('INSERT INTO notifications (id, user_id, type, title, message, resource_type, resource_id, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, data.user_id, data.type, data.title || '', data.message, data.resource_type || null, data.resource_id || null, formatDate());
  return { id, ...data };
}

function getNotifications(userId, filters = {}) {
  let query = 'SELECT * FROM notifications WHERE user_id = ?'; const params = [userId];
  if (filters.read !== undefined) { query += ' AND read = ?'; params.push(filters.read ? 1 : 0); }
  query += ' ORDER BY created_at DESC';
  if (filters.limit) { query += ' LIMIT ?'; params.push(filters.limit); }
  return getDb().prepare(query).all(...params);
}

function getUnreadCount(userId) {
  return (getDb().prepare('SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND read = 0').get(userId)).count;
}

function markRead(id) { getDb().prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(id); return { id, read: true }; }
function markAllRead(userId) { getDb().prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(userId); return { userId, allRead: true }; }

module.exports = { initializeTable, createNotification, getNotifications, getUnreadCount, markRead, markAllRead };
