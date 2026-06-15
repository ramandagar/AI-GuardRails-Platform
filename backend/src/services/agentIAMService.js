const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');
const crypto = require('crypto');

const CREATE_IDENTITIES_TABLE = `CREATE TABLE IF NOT EXISTS agent_identities (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL UNIQUE,
  did TEXT UNIQUE,
  public_key TEXT,
  jwt_token TEXT,
  trust_score REAL DEFAULT 1.0,
  purpose TEXT,
  purpose_vector TEXT,
  scope TEXT,
  status TEXT DEFAULT 'active' CHECK(status IN ('active', 'suspended', 'revoked')),
  last_seen_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_CREDENTIALS_TABLE = `CREATE TABLE IF NOT EXISTS agent_credentials (
  id TEXT PRIMARY KEY,
  identity_id TEXT NOT NULL,
  credential_type TEXT NOT NULL,
  credential_value TEXT NOT NULL,
  scope TEXT,
  expires_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

const HMAC_SECRET = process.env.AGENT_JWT_SECRET || 'agent-identity-hmac-secret-key-change-in-prod';

function initializeTable() {
  const db = getDb();
  db.exec(CREATE_IDENTITIES_TABLE);
  db.exec(CREATE_CREDENTIALS_TABLE);
}

function generateHmacJWT(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const tokenPayload = { ...payload, iat: now, exp: now + 365 * 24 * 60 * 60 };
  const body = Buffer.from(JSON.stringify(tokenPayload)).toString('base64url');
  const signature = crypto.createHmac('sha256', HMAC_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
}

function verifyHmacJWT(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const expectedSig = crypto.createHmac('sha256', HMAC_SECRET).update(`${parts[0]}.${parts[1]}`).digest('base64url');
  if (expectedSig !== parts[2]) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

function createIdentity(agentId, purpose = '', scope = '') {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM agent_identities WHERE agent_id = ?').get(agentId);
  if (existing) throw new Error(`Identity already exists for agent ${agentId}`);

  const id = generateId();
  const did = `did:guardrails:${agentId}`;
  const keyPair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const publicKey = keyPair.publicKey.export({ type: 'spki', format: 'pem' });

  const token = generateHmacJWT({ sub: agentId, did, purpose, scope, jti: id });
  const now = formatDate();

  db.prepare(`INSERT INTO agent_identities (id, agent_id, did, public_key, jwt_token, trust_score, purpose, scope, status, last_seen_at)
    VALUES (?,?,?,?,?,1.0,?,?,'active',?)`)
    .run(id, agentId, did, publicKey, token, purpose, scope, now);

  const credId = generateId();
  const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`INSERT INTO agent_credentials (id, identity_id, credential_type, credential_value, scope, expires_at)
    VALUES (?,?,?,?,?,?)`)
    .run(credId, id, 'jwt', token, scope, expiresAt);

  logger.info(`Identity created for agent ${agentId}: ${id}`);
  return { id, agent_id: agentId, did, public_key: publicKey, jwt_token: token, purpose, scope, status: 'active' };
}

function verifyIdentity(token) {
  const payload = verifyHmacJWT(token);
  if (!payload) return { valid: false, error: 'Invalid or expired token' };

  const db = getDb();
  const identity = db.prepare('SELECT * FROM agent_identities WHERE agent_id = ?').get(payload.sub);
  if (!identity) return { valid: false, error: 'Identity not found' };
  if (identity.status !== 'active') return { valid: false, error: `Identity ${identity.status}` };

  db.prepare('UPDATE agent_identities SET last_seen_at = ? WHERE id = ?').run(formatDate(), identity.id);
  return { valid: true, identity: { ...identity, jwt_token: undefined } };
}

function rotateCredentials(agentId) {
  const db = getDb();
  const identity = db.prepare('SELECT * FROM agent_identities WHERE agent_id = ?').get(agentId);
  if (!identity) throw new Error('Identity not found');
  if (identity.status === 'revoked') throw new Error('Cannot rotate credentials for revoked identity');

  const newToken = generateHmacJWT({ sub: agentId, did: identity.did, purpose: identity.purpose, scope: identity.scope, jti: generateId() });
  const now = formatDate();
  db.prepare('UPDATE agent_identities SET jwt_token = ?, updated_at = ? WHERE id = ?').run(newToken, now, identity.id);

  const credId = generateId();
  const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`INSERT INTO agent_credentials (id, identity_id, credential_type, credential_value, scope, expires_at) VALUES (?,?,?,?,?,?)`)
    .run(credId, identity.id, 'jwt', newToken, identity.scope, expiresAt);

  logger.info(`Credentials rotated for agent ${agentId}`);
  return { agent_id: agentId, jwt_token: newToken, rotated_at: now };
}

function revokeIdentity(agentId) {
  const db = getDb();
  const identity = db.prepare('SELECT * FROM agent_identities WHERE agent_id = ?').get(agentId);
  if (!identity) throw new Error('Identity not found');

  db.prepare("UPDATE agent_identities SET status = 'revoked', updated_at = ? WHERE id = ?").run(formatDate(), identity.id);
  logger.info(`Identity revoked for agent ${agentId}`);
  return { agent_id: agentId, status: 'revoked' };
}

function getIdentity(agentId) {
  const db = getDb();
  const identity = db.prepare('SELECT * FROM agent_identities WHERE agent_id = ?').get(agentId);
  if (!identity) throw new Error('Identity not found');
  const credentials = db.prepare('SELECT id, credential_type, scope, expires_at, created_at FROM agent_credentials WHERE identity_id = ?').all(identity.id);
  return { ...identity, jwt_token: undefined, credentials };
}

function updateTrustScore(agentId, score) {
  const db = getDb();
  if (score < 0 || score > 1) throw new Error('Trust score must be between 0 and 1');
  db.prepare('UPDATE agent_identities SET trust_score = ?, updated_at = ? WHERE agent_id = ?').run(score, formatDate(), agentId);
  return { agent_id: agentId, trust_score: score };
}

function listIdentities() {
  const db = getDb();
  return db.prepare('SELECT id, agent_id, did, trust_score, purpose, scope, status, last_seen_at, created_at FROM agent_identities ORDER BY created_at DESC').all();
}

module.exports = { initializeTable, createIdentity, verifyIdentity, rotateCredentials, revokeIdentity, getIdentity, updateTrustScore, listIdentities };
