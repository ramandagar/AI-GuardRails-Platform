const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const logger = require('../utils/logger');

const CREATE_SESSIONS = `CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT, ip_address TEXT, user_agent TEXT,
  expires_at TEXT, created_at TEXT DEFAULT (datetime('now'))
)`;
const CREATE_API_KEYS = `CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, key_hash TEXT NOT NULL, name TEXT,
  rate_limit_per_minute INTEGER DEFAULT 60, last_used TEXT, created_at TEXT DEFAULT (datetime('now')), expires_at TEXT
)`;
const CREATE_SECURITY = `CREATE TABLE IF NOT EXISTS security_events (
  id TEXT PRIMARY KEY, event_type TEXT NOT NULL, severity TEXT DEFAULT 'medium', details TEXT,
  user_id TEXT, ip_address TEXT, created_at TEXT DEFAULT (datetime('now'))
)`;
const CREATE_IP_WHITELIST = `CREATE TABLE IF NOT EXISTS ip_whitelist (
  id TEXT PRIMARY KEY, ip_range TEXT NOT NULL, description TEXT, created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_SESSIONS); getDb().exec(CREATE_API_KEYS); getDb().exec(CREATE_SECURITY); getDb().exec(CREATE_IP_WHITELIST); }

function createSession(userId, token, ip, userAgent) {
  const db = getDb(); const id = generateId();
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO user_sessions (id, user_id, token_hash, ip_address, user_agent, expires_at, created_at) VALUES (?,?,?,?,?,?,?)').run(id, userId, tokenHash, ip, userAgent, expires, formatDate());
  return { id, expires_at: expires };
}

function listSessions(userId) { return getDb().prepare('SELECT id, user_id, ip_address, user_agent, created_at, expires_at FROM user_sessions WHERE user_id = ? ORDER BY created_at DESC').all(userId); }
function revokeSession(id) { getDb().prepare('DELETE FROM user_sessions WHERE id = ?').run(id); return { id, revoked: true }; }
function revokeAllSessions(userId) { getDb().prepare('DELETE FROM user_sessions WHERE user_id = ?').run(userId); return { userId, allRevoked: true }; }

function createApiKey(userId, name, rateLimit = 60) {
  const db = getDb(); const id = generateId();
  const key = `agr_${crypto.randomBytes(32).toString('hex')}`;
  const keyHash = crypto.createHash('sha256').update(key).digest('hex');
  db.prepare('INSERT INTO api_keys (id, user_id, key_hash, name, rate_limit_per_minute, created_at) VALUES (?,?,?,?,?,?)').run(id, userId, keyHash, name, rateLimit, formatDate());
  return { id, key, name, rate_limit_per_minute: rateLimit };
}

function validateApiKey(key) {
  const keyHash = crypto.createHash('sha256').update(key).digest('hex');
  const apiKey = getDb().prepare('SELECT * FROM api_keys WHERE key_hash = ?').get(keyHash);
  if (!apiKey) return null;
  getDb().prepare('UPDATE api_keys SET last_used = ? WHERE id = ?').run(formatDate(), apiKey.id);
  return apiKey;
}

function listApiKeys(userId) { return getDb().prepare('SELECT id, name, rate_limit_per_minute, last_used, created_at FROM api_keys WHERE user_id = ?').all(userId); }
function revokeApiKey(id) { getDb().prepare('DELETE FROM api_keys WHERE id = ?').run(id); return { id, revoked: true }; }

function logSecurityEvent(data) {
  const id = generateId();
  getDb().prepare('INSERT INTO security_events (id, event_type, severity, details, user_id, ip_address, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, data.event_type, data.severity || 'medium', JSON.stringify(data.details || {}), data.user_id || null, data.ip_address || null, formatDate());
  return { id };
}

function getSecurityDashboard() {
  const db = getDb();
  const failedLogins = (db.prepare("SELECT COUNT(*) as c FROM security_events WHERE event_type = 'failed_login' AND created_at > datetime('now', '-24 hours')").get()).c;
  const blockedIPs = (db.prepare("SELECT COUNT(*) as c FROM security_events WHERE event_type = 'blocked_ip' AND created_at > datetime('now', '-24 hours')").get()).c;
  const recentEvents = db.prepare('SELECT * FROM security_events ORDER BY created_at DESC LIMIT 20').all();
  return { failed_logins_24h: failedLogins, blocked_ips_24h: blockedIPs, recent_events: recentEvents };
}

function checkIPWhitelist(ip) {
  const whitelist = getDb().prepare('SELECT * FROM ip_whitelist').all();
  if (whitelist.length === 0) return true;
  return whitelist.some(entry => {
    if (entry.ip_range.includes('/')) return ip.startsWith(entry.ip_range.split('/')[0].slice(0, -1));
    return ip === entry.ip_range;
  });
}

function scanForPII() {
  const db = getDb();
  const issues = [];
  const sessions = db.prepare('SELECT id, input, final_output FROM execution_sessions LIMIT 100').all();
  sessions.forEach(s => {
    // Create fresh regex instances per iteration to avoid lastIndex state issues
    const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
    const ssnRegex = /\b\d{3}-\d{2}-\d{4}\b/g;
    if (s.input && (emailRegex.test(s.input) || ssnRegex.test(s.input))) issues.push({ type: 'pii_in_input', sessionId: s.id });
    if (s.final_output) {
      const emailRegex2 = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
      const ssnRegex2 = /\b\d{3}-\d{2}-\d{4}\b/g;
      if (emailRegex2.test(s.final_output) || ssnRegex2.test(s.final_output)) issues.push({ type: 'pii_in_output', sessionId: s.id });
    }
  });
  return { scanned: sessions.length, issues, riskLevel: issues.length > 5 ? 'high' : issues.length > 0 ? 'medium' : 'low' };
}

module.exports = { initializeTable, createSession, listSessions, revokeSession, revokeAllSessions, createApiKey, validateApiKey, listApiKeys, revokeApiKey, logSecurityEvent, getSecurityDashboard, checkIPWhitelist, scanForPII };
