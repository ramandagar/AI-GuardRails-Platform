const { z } = require('zod');
const crypto = require('crypto');
const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');

// --- Zod schemas ---

const createIdentitySchema = z.object({
  agent_id: z.string().min(1, 'agent_id is required'),
  display_name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  capabilities: z.array(z.string()).optional(),
  allowed_endpoints: z.array(z.string()).optional(),
  metadata: z.record(z.any()).optional(),
});

const rotateCredentialsSchema = z.object({
  identity_id: z.string().min(1, 'identity_id is required'),
  reason: z.string().max(500).optional(),
});

// --- Table creation ---

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS agent_identities (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,
  public_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL UNIQUE,
  status TEXT DEFAULT 'active' CHECK(status IN ('active', 'suspended', 'revoked')),
  capabilities TEXT,
  allowed_endpoints TEXT,
  metadata TEXT,
  credential_version INTEGER DEFAULT 1,
  last_verified TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  revoked_at TEXT,
  revoked_by TEXT,
  revocation_reason TEXT
)`;

const CREATE_AUDIT_TABLE = `CREATE TABLE IF NOT EXISTS identity_audit_log (
  id TEXT PRIMARY KEY,
  identity_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT,
  performed_by TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  getDb().exec(CREATE_TABLE);
  getDb().exec(CREATE_AUDIT_TABLE);
}

// --- Crypto helpers ---

function generateKeyPair() {
  // Generate RSA key pair
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKey, privateKey };
}

function computeFingerprint(publicKey) {
  return crypto.createHash('sha256').update(publicKey).digest('hex').substring(0, 32);
}

function signData(privateKey, data) {
  const sign = crypto.createSign('SHA256');
  sign.update(typeof data === 'string' ? data : JSON.stringify(data));
  return sign.sign(privateKey, 'base64');
}

function verifySignature(publicKey, data, signature) {
  try {
    const verify = crypto.createVerify('SHA256');
    verify.update(typeof data === 'string' ? data : JSON.stringify(data));
    return verify.verify(publicKey, signature, 'base64');
  } catch (err) {
    logger.error(`Signature verification error: ${err.message}`);
    return false;
  }
}

// In-memory key store (in production, use a proper key vault)
const keyStore = new Map();

// --- Core functions ---

function createIdentity(data) {
  const validated = createIdentitySchema.parse(data);
  const db = getDb();

  // Check for duplicate active identity for this agent
  const existing = db.prepare(
    "SELECT id FROM agent_identities WHERE agent_id = ? AND status = 'active'"
  ).get(validated.agent_id);

  if (existing) {
    throw new ConflictError(`Agent ${validated.agent_id} already has an active identity (${existing.id})`);
  }

  const { publicKey, privateKey } = generateKeyPair();
  const fingerprint = computeFingerprint(publicKey);
  const id = generateId();

  db.prepare(`INSERT INTO agent_identities
    (id, agent_id, display_name, description, public_key, fingerprint, capabilities, allowed_endpoints, metadata)
    VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(
      id,
      validated.agent_id,
      validated.display_name,
      validated.description || null,
      publicKey,
      fingerprint,
      JSON.stringify(validated.capabilities || []),
      JSON.stringify(validated.allowed_endpoints || []),
      JSON.stringify(validated.metadata || {})
    );

  // Store private key securely (in-memory for demo; use vault in prod)
  keyStore.set(id, { privateKey, publicKey, version: 1 });

  // Audit
  auditAction(id, validated.agent_id, 'created', { fingerprint }, 'system');

  logger.info(`Identity created for agent ${validated.agent_id}: ${id} (fingerprint: ${fingerprint})`);

  return getIdentity(id);
}

function getIdentity(id) {
  const db = getDb();
  const identity = db.prepare('SELECT * FROM agent_identities WHERE id = ?').get(id);
  if (!identity) {
    throw new NotFoundError('Identity not found');
  }
  // Parse JSON fields
  identity.capabilities = JSON.parse(identity.capabilities || '[]');
  identity.allowed_endpoints = JSON.parse(identity.allowed_endpoints || '[]');
  identity.metadata = JSON.parse(identity.metadata || '{}');
  // Remove public key from response (sensitive)
  identity.has_key = !!identity.public_key;
  delete identity.public_key;
  return identity;
}

function listIdentities(agentId) {
  const db = getDb();
  let query = 'SELECT * FROM agent_identities';
  const params = [];

  if (agentId) {
    query += ' WHERE agent_id = ?';
    params.push(agentId);
  }

  query += ' ORDER BY created_at DESC';

  const identities = db.prepare(query).all(...params);

  return identities.map(id => {
    id.capabilities = JSON.parse(id.capabilities || '[]');
    id.allowed_endpoints = JSON.parse(id.allowed_endpoints || '[]');
    id.has_key = !!id.public_key;
    delete id.public_key;
    return id;
  });
}

function verifyIdentity(identityId, data, signature) {
  const db = getDb();

  const identity = db.prepare('SELECT * FROM agent_identities WHERE id = ?').get(identityId);
  if (!identity) {
    throw new NotFoundError('Identity not found');
  }

  if (identity.status !== 'active') {
    return {
      verified: false,
      reason: `Identity is ${identity.status}`,
      identity_id: identityId,
    };
  }

  const keyData = keyStore.get(identityId);
  if (!keyData) {
    return {
      verified: false,
      reason: 'Private key not available for verification',
      identity_id: identityId,
    };
  }

  const isValid = verifySignature(identity.public_key, data, signature);

  // Update last verified
  db.prepare('UPDATE agent_identities SET last_verified = ? WHERE id = ?')
    .run(formatDate(), identityId);

  // Audit
  auditAction(identityId, identity.agent_id, isValid ? 'verified' : 'verification_failed', {
    data_hash: crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex').substring(0, 16),
  }, 'system');

  logger.info(`Identity ${identityId} verification: ${isValid ? 'PASS' : 'FAIL'}`);

  return {
    verified: isValid,
    identity_id: identityId,
    agent_id: identity.agent_id,
    fingerprint: identity.fingerprint,
    credential_version: identity.credential_version,
    verified_at: formatDate(),
  };
}

function signChallenge(identityId, challenge) {
  const keyData = keyStore.get(identityId);
  if (!keyData) {
    throw new NotFoundError('Identity key not found');
  }

  const signature = signData(keyData.privateKey, challenge);

  return {
    identity_id: identityId,
    challenge,
    signature,
    algorithm: 'SHA256withRSA',
    signed_at: formatDate(),
  };
}

function rotateCredentials(identityId, reason = 'manual_rotation') {
  const db = getDb();

  const identity = db.prepare('SELECT * FROM agent_identities WHERE id = ?').get(identityId);
  if (!identity) {
    throw new NotFoundError('Identity not found');
  }

  if (identity.status === 'revoked') {
    throw new ConflictError('Cannot rotate credentials for a revoked identity');
  }

  const { publicKey, privateKey } = generateKeyPair();
  const fingerprint = computeFingerprint(publicKey);
  const newVersion = (identity.credential_version || 1) + 1;

  db.prepare(`UPDATE agent_identities SET
    public_key = ?, fingerprint = ?, credential_version = ?,
    status = 'active', updated_at = ?
    WHERE id = ?`)
    .run(publicKey, fingerprint, newVersion, formatDate(), identityId);

  // Update key store
  keyStore.set(identityId, { privateKey, publicKey, version: newVersion });

  // Audit
  auditAction(identityId, identity.agent_id, 'credentials_rotated', {
    old_fingerprint: identity.fingerprint,
    new_fingerprint: fingerprint,
    version: newVersion,
    reason,
  }, 'system');

  logger.info(`Credentials rotated for identity ${identityId}: version ${newVersion}, new fingerprint: ${fingerprint}`);

  return getIdentity(identityId);
}

function revokeIdentity(identityId, revokedBy, reason) {
  const db = getDb();

  const identity = db.prepare('SELECT * FROM agent_identities WHERE id = ?').get(identityId);
  if (!identity) {
    throw new NotFoundError('Identity not found');
  }

  if (identity.status === 'revoked') {
    throw new ConflictError('Identity is already revoked');
  }

  db.prepare(`UPDATE agent_identities SET
    status = 'revoked', revoked_at = ?, revoked_by = ?, revocation_reason = ?, updated_at = ?
    WHERE id = ?`)
    .run(formatDate(), revokedBy, reason || 'No reason provided', formatDate(), identityId);

  // Remove from key store
  keyStore.delete(identityId);

  // Audit
  auditAction(identityId, identity.agent_id, 'revoked', {
    reason: reason || 'No reason provided',
    revoked_by: revokedBy,
  }, revokedBy);

  logger.warn(`Identity revoked: ${identityId} by ${revokedBy}`);

  return { id: identityId, status: 'revoked', revoked_at: formatDate() };
}

function suspendIdentity(identityId, suspendedBy, reason) {
  const db = getDb();

  const identity = db.prepare('SELECT * FROM agent_identities WHERE id = ?').get(identityId);
  if (!identity) {
    throw new NotFoundError('Identity not found');
  }

  if (identity.status !== 'active') {
    throw new ConflictError(`Cannot suspend identity with status: ${identity.status}`);
  }

  db.prepare("UPDATE agent_identities SET status = 'suspended', updated_at = ? WHERE id = ?")
    .run(formatDate(), identityId);

  auditAction(identityId, identity.agent_id, 'suspended', {
    reason: reason || 'No reason provided',
    suspended_by: suspendedBy,
  }, suspendedBy);

  logger.warn(`Identity suspended: ${identityId} by ${suspendedBy}`);
  return { id: identityId, status: 'suspended' };
}

function auditAction(identityId, agentId, action, details, performedBy) {
  const db = getDb();
  db.prepare('INSERT INTO identity_audit_log (id, identity_id, agent_id, action, details, performed_by) VALUES (?,?,?,?,?,?)')
    .run(generateId(), identityId, agentId, action, JSON.stringify(details || {}), performedBy);
}

function getIdentityAuditLog(identityId) {
  return getDb().prepare('SELECT * FROM identity_audit_log WHERE identity_id = ? ORDER BY created_at DESC').all(identityId);
}

module.exports = {
  initializeTable,
  createIdentity,
  getIdentity,
  listIdentities,
  verifyIdentity,
  signChallenge,
  rotateCredentials,
  revokeIdentity,
  suspendIdentity,
  getIdentityAuditLog,
  createIdentitySchema,
  rotateCredentialsSchema,
};
