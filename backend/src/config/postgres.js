const { Pool } = require('pg');
const logger = require('../utils/logger');

let pool = null;

function initializePostgres(databaseUrl) {
  pool = new Pool({
    connectionString: databaseUrl,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pool.on('error', (err) => {
    logger.error('PostgreSQL pool error:', err.message);
  });

  logger.info('PostgreSQL pool initialized');
  return pool;
}

function getPool() {
  if (!pool) throw new Error('PostgreSQL not initialized. Call initializePostgres() first.');
  return pool;
}

// Wrapper that mimics SQLite's synchronous API using async/await
class PostgresAdapter {
  constructor(pool) {
    this.pool = pool;
  }

  async query(sql, params = []) {
    // Convert SQLite ? placeholders to PostgreSQL $1, $2, etc.
    let paramIndex = 0;
    const pgSql = sql.replace(/\?/g, () => `$${++paramIndex}`);
    const result = await this.pool.query(pgSql, params);
    return result;
  }

  async exec(sql) {
    await this.pool.query(sql);
  }

  prepare(sql) {
    const adapter = this;
    return {
      async run(...params) {
        const result = await adapter.query(sql, params);
        return { changes: result.rowCount };
      },
      async get(...params) {
        const result = await adapter.query(sql, params);
        return result.rows[0] || null;
      },
      async all(...params) {
        const result = await adapter.query(sql, params);
        return result.rows;
      },
    };
  }

  async close() {
    if (pool) {
      await pool.end();
      pool = null;
      logger.info('PostgreSQL pool closed');
    }
  }
}

module.exports = { initializePostgres, getPool, PostgresAdapter };
