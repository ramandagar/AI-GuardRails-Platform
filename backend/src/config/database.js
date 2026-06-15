const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('./index');
const logger = require('../utils/logger');

let db = null;

function getDb() {
  if (!db) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return db;
}

function initializeDatabase() {
  const dbPath = config.dbPath;

  // Skip directory creation for in-memory databases
  if (dbPath !== ':memory:') {
    const dbDir = path.dirname(dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
      logger.info(`Created database directory: ${dbDir}`);
    }
  }

  db = new Database(dbPath);

  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  db.pragma('cache_size = -64000');
  db.pragma('temp_store = MEMORY');

  logger.info(`Database initialized at: ${dbPath} (WAL mode enabled)`);

  return db;
}

function closeDb() {
  if (db) {
    try {
      db.close();
      logger.info('Database connection closed');
    } catch (err) {
      logger.error('Error closing database:', err);
    }
    db = null;
  }
}

module.exports = {
  getDb,
  initializeDatabase,
  closeDb,
};
