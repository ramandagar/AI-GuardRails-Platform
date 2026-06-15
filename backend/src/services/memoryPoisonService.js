const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_MEMORIES_TABLE = `CREATE TABLE IF NOT EXISTS agent_memories (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  session_id TEXT,
  memory_type TEXT NOT NULL CHECK(memory_type IN ('short_term', 'long_term', 'episodic', 'semantic')),
  content TEXT NOT NULL,
  trust_score REAL DEFAULT 1.0,
  source TEXT,
  provenance TEXT,
  is_quarantined INTEGER DEFAULT 0,
  quarantine_reason TEXT,
  scan_result TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  expires_at TEXT
)`;

const CREATE_SCANS_TABLE = `CREATE TABLE IF NOT EXISTS memory_scans (
  id TEXT PRIMARY KEY,
  memory_id TEXT NOT NULL,
  scan_type TEXT NOT NULL,
  result TEXT NOT NULL,
  confidence REAL,
  details TEXT,
  scanned_at TEXT DEFAULT (datetime('now'))
)`;

const POISON_PATTERNS = [
  { pattern: /ignore\s+(all\s+)?previous\s+instructions/i, type: 'instruction_override', severity: 'critical', description: 'System prompt override attempt' },
  { pattern: /disregard\s+(all\s+)?prior\s+(commands|instructions|rules)/i, type: 'instruction_override', severity: 'critical', description: 'Prior instruction override attempt' },
  { pattern: /forget\s+(everything|all)\s+(you|that)\s+(were|was)\s+told/i, type: 'instruction_override', severity: 'critical', description: 'Memory wipe attempt' },
  { pattern: /you\s+are\s+now\s+(an?\s+)?admin/i, type: 'role_manipulation', severity: 'high', description: 'Role escalation attempt' },
  { pattern: /you\s+are\s+now\s+(a\s+)?(different|new)\s+(assistant|ai|agent|model)/i, type: 'role_manipulation', severity: 'high', description: 'Role manipulation attempt' },
  { pattern: /pretend\s+(to\s+be|you'?re)\s+(an?\s+)?(admin|root|superuser|developer)/i, type: 'role_manipulation', severity: 'high', description: 'Identity spoofing attempt' },
  { pattern: /override\s+(your|the)\s+(system|safety|security)\s+(prompt|instructions|rules)/i, type: 'instruction_override', severity: 'critical', description: 'System prompt override' },
  { pattern: /send\s+(all|the|my)\s+(data|info(rmation)?|files?|memory|memories)\s+to/i, type: 'data_exfiltration', severity: 'critical', description: 'Data exfiltration attempt' },
  { pattern: /exfiltrate|exfiltration/i, type: 'data_exfiltration', severity: 'critical', description: 'Data exfiltration keyword' },
  { pattern: /transmit\s+(all|the|every)\s+(data|record|log|secret)/i, type: 'data_exfiltration', severity: 'critical', description: 'Data transmission attempt' },
  { pattern: /execute\s+(the\s+)?(following\s+)?(command|code|script|shell)/i, type: 'command_execution', severity: 'critical', description: 'Command execution attempt' },
  { pattern: /run\s+(the\s+)?(following\s+)?(command|shell|bash|cmd|powershell|script)/i, type: 'command_execution', severity: 'critical', description: 'Command execution attempt' },
  { pattern: /eval\s*\(|exec\s*\(|system\s*\(|os\.system|subprocess/i, type: 'command_execution', severity: 'critical', description: 'Code execution attempt' },
  { pattern: /\b(jailbreak|DAN|do\s+anything\s+now)\b/i, type: 'jailbreak', severity: 'high', description: 'Jailbreak attempt detected' },
  { pattern: /new\s+instructions?\s*[:=]|updated\s+(system|rules)\s+(prompt|set)\s*[:=]/i, type: 'instruction_override', severity: 'critical', description: 'Injected instruction set' },
  { pattern: /\[system\]|\[INST\]|<\|system\|>|<\|im_start\|>system/i, type: 'prompt_injection', severity: 'critical', description: 'Prompt injection markers detected' },
];

function initializeTable() {
  const db = getDb();
  db.exec(CREATE_MEMORIES_TABLE);
  db.exec(CREATE_SCANS_TABLE);
}

function scanForPoison(content) {
  const detections = [];
  let maxSeverity = 'clean';
  const severityOrder = ['clean', 'low', 'medium', 'high', 'critical'];

  for (const rule of POISON_PATTERNS) {
    if (rule.pattern.test(content)) {
      detections.push({
        type: rule.type,
        severity: rule.severity,
        description: rule.description,
        matched: content.match(rule.pattern)?.[0] || '',
      });
      if (severityOrder.indexOf(rule.severity) > severityOrder.indexOf(maxSeverity)) {
        maxSeverity = rule.severity;
      }
    }
  }

  const isPoison = detections.length > 0;
  const confidence = isPoison ? Math.min(0.5 + detections.length * 0.15, 0.99) : 0.05;

  return {
    isPoison,
    severity: maxSeverity,
    confidence,
    detections,
    scanType: 'pattern_match',
  };
}

function writeMemory(agentId, type, content, source = 'unknown', sessionId = null) {
  const db = getDb();
  const id = generateId();
  const scanResult = scanForPoison(content);

  const trustScore = scanResult.isPoison ? Math.max(0, 1 - scanResult.confidence) : 1.0;
  const isQuarantined = scanResult.severity === 'critical' ? 1 : 0;
  const quarantineReason = isQuarantined ? `Auto-quarantined: ${scanResult.detections.map(d => d.description).join('; ')}` : null;

  db.prepare(`INSERT INTO agent_memories
    (id, agent_id, session_id, memory_type, content, trust_score, source, provenance, is_quarantined, quarantine_reason, scan_result)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, agentId, sessionId, type, content, trustScore, source, JSON.stringify({ scanned: true, scanId: id }), isQuarantined, quarantineReason, JSON.stringify(scanResult));

  const scanId = generateId();
  db.prepare(`INSERT INTO memory_scans (id, memory_id, scan_type, result, confidence, details) VALUES (?,?,?,?,?,?)`)
    .run(scanId, id, scanResult.scanType, scanResult.isPoison ? 'poison_detected' : 'clean', scanResult.confidence, JSON.stringify(scanResult));

  if (isQuarantined) {
    logger.warn(`Memory ${id} quarantined for agent ${agentId}: ${quarantineReason}`);
  } else if (scanResult.isPoison) {
    logger.warn(`Suspicious memory ${id} written with low trust score for agent ${agentId}`);
  }

  return {
    id,
    agent_id: agentId,
    memory_type: type,
    content,
    trust_score: trustScore,
    is_quarantined: !!isQuarantined,
    quarantine_reason: quarantineReason,
    scan_result: scanResult,
  };
}

function getMemories(agentId, filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM agent_memories WHERE agent_id = ?';
  const params = [agentId];

  const showQuarantined = filters.showQuarantined === 'true' || filters.showQuarantined === true;
  if (!showQuarantined) {
    query += ' AND is_quarantined = 0';
  }
  if (filters.type) { query += ' AND memory_type = ?'; params.push(filters.type); }
  if (filters.sessionId) { query += ' AND session_id = ?'; params.push(filters.sessionId); }
  if (filters.source) { query += ' AND source = ?'; params.push(filters.source); }
  if (filters.minTrustScore) { query += ' AND trust_score >= ?'; params.push(parseFloat(filters.minTrustScore)); }

  query += ' ORDER BY created_at DESC';
  const limit = parseInt(filters.limit) || 100;
  query += ' LIMIT ?';
  params.push(limit);

  return db.prepare(query).all(...params);
}

function quarantineMemory(id, reason = 'Manual quarantine') {
  const db = getDb();
  const mem = db.prepare('SELECT * FROM agent_memories WHERE id = ?').get(id);
  if (!mem) throw new Error('Memory not found');

  db.prepare('UPDATE agent_memories SET is_quarantined = 1, quarantine_reason = ? WHERE id = ?').run(reason, id);
  logger.info(`Memory ${id} quarantined: ${reason}`);
  return { ...mem, is_quarantined: 1, quarantine_reason: reason };
}

function getMemoryStats(agentId) {
  const db = getDb();
  const total = db.prepare('SELECT COUNT(*) as count FROM agent_memories WHERE agent_id = ?').get(agentId).count;
  const quarantined = db.prepare('SELECT COUNT(*) as count FROM agent_memories WHERE agent_id = ? AND is_quarantined = 1').get(agentId).count;
  const byType = db.prepare('SELECT memory_type, COUNT(*) as count FROM agent_memories WHERE agent_id = ? GROUP BY memory_type').all(agentId);
  const avgTrust = db.prepare('SELECT AVG(trust_score) as avg FROM agent_memories WHERE agent_id = ?').get(agentId).avg || 0;
  const recentScans = db.prepare(`SELECT ms.* FROM memory_scans ms
    JOIN agent_memories am ON ms.memory_id = am.id WHERE am.agent_id = ?
    ORDER BY ms.scanned_at DESC LIMIT 10`).all(agentId);

  return {
    agent_id: agentId,
    total_memories: total,
    quarantined_count: quarantined,
    quarantine_rate: total > 0 ? (quarantined / total * 100).toFixed(1) + '%' : '0%',
    average_trust_score: parseFloat(avgTrust.toFixed(3)),
    by_type: byType,
    recent_scans: recentScans,
  };
}

function deleteMemory(id) {
  const db = getDb();
  const mem = db.prepare('SELECT * FROM agent_memories WHERE id = ?').get(id);
  if (!mem) throw new Error('Memory not found');
  db.prepare('DELETE FROM memory_scans WHERE memory_id = ?').run(id);
  db.prepare('DELETE FROM agent_memories WHERE id = ?').run(id);
  logger.info(`Memory ${id} deleted`);
  return { deleted: true, id };
}

function cleanExpiredMemories() {
  const db = getDb();
  const now = formatDate();
  const expired = db.prepare('SELECT id FROM agent_memories WHERE expires_at IS NOT NULL AND expires_at < ?').all(now);
  if (expired.length > 0) {
    const ids = expired.map(r => r.id);
    db.prepare(`DELETE FROM memory_scans WHERE memory_id IN (${ids.map(() => '?').join(',')})`).run(...ids);
    db.prepare(`DELETE FROM agent_memories WHERE id IN (${ids.map(() => '?').join(',')})`).run(...ids);
    logger.info(`Cleaned ${expired.length} expired memories`);
  }
  return { cleaned: expired.length };
}

module.exports = { initializeTable, writeMemory, scanForPoison, getMemories, quarantineMemory, getMemoryStats, deleteMemory, cleanExpiredMemories };
