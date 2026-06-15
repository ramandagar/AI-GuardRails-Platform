const config = require('./index');
const logger = require('../utils/logger');

let db = null;
let dbType = 'sqlite';

function initializeDatabase() {
  dbType = config.dbType || 'sqlite';
  
  if (dbType === 'postgres') {
    const { initializePostgres, PostgresAdapter } = require('./postgres');
    const pool = initializePostgres(config.databaseUrl);
    db = new PostgresAdapter(pool);
    logger.info('Using PostgreSQL database');
  } else {
    const { initializeDatabase: initSqlite, getDb: getSqlite } = require('./database');
    initSqlite();
    const sqliteDb = getSqlite();
    // Wrap SQLite to provide consistent interface
    db = {
      exec: (sql) => sqliteDb.exec(sql),
      prepare: (sql) => sqliteDb.prepare(sql),
      transaction: (fn) => sqliteDb.transaction(fn),
      close: () => {
        const { closeDb } = require('./database');
        closeDb();
      },
    };
    logger.info('Using SQLite database');
  }
  return db;
}

function getDb() {
  if (!db) throw new Error('Database not initialized. Call initializeDatabase() first.');
  return db;
}

function closeDb() {
  if (db && db.close) {
    db.close();
    db = null;
  }
}

function getDbType() {
  return dbType;
}

module.exports = { initializeDatabase, getDb, closeDb, getDbType };
