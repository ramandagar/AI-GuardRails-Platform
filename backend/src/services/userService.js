const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');
const { NotFoundError, ConflictError, UnauthorizedError } = require('../utils/errors');
const config = require('../config');

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(255),
  role: z.enum(['admin', 'operator', 'viewer']).default('viewer'),
});

const updateUserSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  email: z.string().email().optional(),
  role: z.enum(['admin', 'operator', 'viewer']).optional(),
});

async function createUser(data) {
  const validated = createUserSchema.parse(data);
  const db = getDb();

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(validated.email.toLowerCase());
  if (existing) {
    throw new ConflictError('A user with this email already exists');
  }

  const id = generateId();
  const now = formatDate();
  const passwordHash = await bcrypt.hash(validated.password, 12);

  const stmt = db.prepare(`
    INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(id, validated.email.toLowerCase(), passwordHash, validated.name, validated.role, now, now);

  logger.info(`User created: ${id} (${validated.email})`);
  return getUserById(id);
}

function getUserById(id) {
  const db = getDb();
  const user = db.prepare('SELECT id, email, name, role, created_at, updated_at FROM users WHERE id = ?').get(id);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return user;
}

function getUserByEmail(email) {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return user;
}

async function authenticateUser(email, password) {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());

  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const token = jwt.sign(
    { userId: user.id, email: user.email, role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );

  logger.info(`User authenticated: ${user.email}`);

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  };
}

function listUsers(filters = {}) {
  const db = getDb();
  const { role, page = 1, perPage = 20 } = filters;

  let query = 'SELECT id, email, name, role, created_at, updated_at FROM users WHERE 1=1';
  const params = [];

  if (role) {
    query += ' AND role = ?';
    params.push(role);
  }

  query += ' ORDER BY created_at ASC';

  const users = db.prepare(query).all(...params);

  const total = users.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const paginatedUsers = users.slice(offset, offset + perPage);

  return {
    data: paginatedUsers,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

async function updateUser(id, data) {
  const validated = updateUserSchema.parse(data);
  const db = getDb();

  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('User not found');
  }

  const fields = [];
  const values = [];

  for (const [key, value] of Object.entries(validated)) {
    if (value !== undefined) {
      if (key === 'email') {
        fields.push(`${key} = ?`);
        values.push(value.toLowerCase());
      } else {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }
  }

  if (fields.length === 0) {
    return getUserById(id);
  }

  fields.push('updated_at = ?');
  values.push(formatDate());
  values.push(id);

  const stmt = db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`);
  stmt.run(...values);

  logger.info(`User updated: ${id}`);
  return getUserById(id);
}

function deleteUser(id) {
  const db = getDb();

  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('User not found');
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);

  logger.info(`User deleted: ${id}`);
  return { id, deleted: true };
}

async function changePassword(id, currentPassword, newPassword) {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  const isPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const now = formatDate();

  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(passwordHash, now, id);

  logger.info(`Password changed for user: ${id}`);
  return { success: true, message: 'Password updated successfully' };
}

module.exports = {
  createUser,
  getUserById,
  getUserByEmail,
  authenticateUser,
  listUsers,
  updateUser,
  changePassword,
  deleteUser,
  createUserSchema,
  updateUserSchema,
};
