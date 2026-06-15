const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const { NotFoundError, ConflictError } = require('../utils/errors');
const logger = require('../utils/logger');

const CREATE_TEAMS = `CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, owner_id TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
)`;
const CREATE_MEMBERS = `CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY, team_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT DEFAULT 'member', joined_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_TEAMS); getDb().exec(CREATE_MEMBERS); }

function createTeam(data, ownerId) {
  const db = getDb(); const id = generateId(); const now = formatDate();
  db.prepare('INSERT INTO teams (id, name, description, owner_id, created_at, updated_at) VALUES (?,?,?,?,?,?)').run(id, data.name, data.description || null, ownerId, now, now);
  const memId = generateId();
  db.prepare('INSERT INTO team_members (id, team_id, user_id, role, joined_at) VALUES (?,?,?,?,?)').run(memId, id, ownerId, 'admin', now);
  logger.info(`Team created: ${id} - ${data.name}`);
  return { id, name: data.name, owner_id: ownerId };
}

function listTeams(userId) {
  return getDb().prepare('SELECT t.* FROM teams t JOIN team_members tm ON t.id = tm.team_id WHERE tm.user_id = ?').all(userId);
}

function addMember(teamId, userId, role = 'member') {
  const db = getDb(); const id = generateId();
  const existing = db.prepare('SELECT * FROM team_members WHERE team_id = ? AND user_id = ?').get(teamId, userId);
  if (existing) throw new ConflictError('User already in team');
  db.prepare('INSERT INTO team_members (id, team_id, user_id, role, joined_at) VALUES (?,?,?,?,?)').run(id, teamId, userId, role, formatDate());
  return { id, team_id: teamId, user_id: userId, role };
}

function removeMember(teamId, userId) {
  getDb().prepare('DELETE FROM team_members WHERE team_id = ? AND user_id = ?').run(teamId, userId);
  return { teamId, userId, removed: true };
}

function getMembers(teamId) {
  return getDb().prepare('SELECT tm.*, u.name, u.email FROM team_members tm JOIN users u ON tm.user_id = u.id WHERE tm.team_id = ?').all(teamId);
}

module.exports = { initializeTable, createTeam, listTeams, addMember, removeMember, getMembers };
