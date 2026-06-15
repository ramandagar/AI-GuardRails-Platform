const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');
const fs = require('fs');
const path = require('path');

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS backups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'full' CHECK(type IN ('full', 'data', 'schema')),
  file_path TEXT,
  size_bytes INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'failed')),
  created_by TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TABLE); }

function createBackup(name, userId, type = 'full') {
  const db = getDb();
  const id = generateId();
  const backupDir = path.join(__dirname, '..', '..', 'backups');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  
  const fileName = `backup_${Date.now()}.db`;
  const filePath = path.join(backupDir, fileName);
  
  try {
    // Use SQLite backup API
    const backupDb = db.backup(filePath);
    backupDb.step();
    backupDb.finish();
    
    const stats = fs.statSync(filePath);
    db.prepare(`INSERT INTO backups (id, name, type, file_path, size_bytes, status, created_by, created_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(id, name, type, filePath, stats.size, 'completed', userId, formatDate());
    
    logger.info(`Backup created: ${name} (${stats.size} bytes)`);
    return { id, name, type, file_path: filePath, size_bytes: stats.size, status: 'completed' };
  } catch (err) {
    db.prepare(`INSERT INTO backups (id, name, type, status, created_by, created_at)
      VALUES (?,?,?,?,?,?)`).run(id, name, type, 'failed', userId, formatDate());
    logger.error(`Backup failed: ${err.message}`);
    throw err;
  }
}

function listBackups() {
  return getDb().prepare('SELECT * FROM backups ORDER BY created_at DESC').all();
}

function deleteBackup(id) {
  const db = getDb();
  const backup = db.prepare('SELECT * FROM backups WHERE id = ?').get(id);
  if (!backup) return null;
  if (backup.file_path && fs.existsSync(backup.file_path)) {
    fs.unlinkSync(backup.file_path);
  }
  db.prepare('DELETE FROM backups WHERE id = ?').run(id);
  return { id, deleted: true };
}

function restoreBackup(id) {
  const db = getDb();
  const backup = db.prepare('SELECT * FROM backups WHERE id = ?').get(id);
  if (!backup) throw new Error('Backup not found');
  if (!backup.file_path || !fs.existsSync(backup.file_path)) throw new Error('Backup file not found');
  // Return the path - actual restore requires app restart
  return { backup, restore_path: backup.file_path, message: 'To restore, replace the database file and restart the application' };
}

module.exports = { initializeTable, createBackup, listBackups, deleteBackup, restoreBackup };
