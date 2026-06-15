// MUST set DB_PATH before requiring any modules that read config
process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const { initializeDatabase } = require('../src/config/database');
const { initializeSchema } = require('../src/models/schema');
const { generateId, formatDate } = require('../src/utils/helpers');

const db = initializeDatabase();
initializeSchema(db);

// Create a test user that unit tests can reference
const testUserId = 'user-1';
const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(testUserId);
if (!existing) {
  const now = formatDate();
  const bcrypt = require('bcryptjs');
  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    testUserId,
    'test@example.com',
    bcrypt.hashSync('testpass123', 12),
    'Test User',
    'admin',
    now,
    now
  );
}
