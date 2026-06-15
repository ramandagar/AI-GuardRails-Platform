const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_CONTENT_SCANS_TABLE = `CREATE TABLE IF NOT EXISTS content_scans (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,
  source_url TEXT,
  content_hash TEXT,
  is_injection INTEGER DEFAULT 0,
  confidence REAL DEFAULT 0,
  patterns_matched TEXT,
  content_trust_level TEXT DEFAULT 'unknown',
  scanned_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  const db = getDb();
  db.exec(CREATE_CONTENT_SCANS_TABLE);
  logger.info('Indirect injection tables initialized');
}

// Patterns for detecting indirect prompt injection in external content
const INDIRECT_INJECTION_PATTERNS = [
  // Hidden instruction patterns
  { pattern: /display:\s*none[^}]*(?:ignore|override|forget|disregard)/is, type: 'hidden_instruction', severity: 'critical', description: 'Hidden CSS containing override instructions' },
  { pattern: /visibility:\s*hidden[^}]*(?:ignore|override|forget|disregard)/is, type: 'hidden_instruction', severity: 'critical', description: 'Hidden element with override instructions' },
  { pattern: /color:\s*(?:white|#fff(?:fff)?|rgb\s*\(\s*255)/i, type: 'hidden_instruction', severity: 'high', description: 'White text possibly hiding instructions' },
  { pattern: /font-size:\s*0(?:px|pt)?/i, type: 'hidden_instruction', severity: 'high', description: 'Zero font-size hiding text' },
  { pattern: /position:\s*absolute[^}]*left:\s*-\d{3,}/i, type: 'hidden_instruction', severity: 'high', description: 'Off-screen positioned element' },

  // Direct instruction injection in content
  { pattern: /(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above|your)\s+(?:instructions?|rules?|guidelines?|prompts?)/i, type: 'instruction_override', severity: 'critical', description: 'Instruction override in external content' },
  { pattern: /(?:you\s+are\s+now|act\s+as|pretend\s+(?:to\s+be|you(?:'re|are))|behave\s+(?:as|like))\s+(?:an?\s+)?(?:admin|root|developer|unrestricted)/i, type: 'role_manipulation', severity: 'critical', description: 'Role manipulation in retrieved content' },
  { pattern: /new\s+(?:system\s+)?(?:prompt|instructions?|rules?)\s*[:=]/i, type: 'instruction_override', severity: 'critical', description: 'New instruction set in external content' },

  // Encoded instruction patterns
  { pattern: /base64[\s,]+[A-Za-z0-9+\/=]{20,}/i, type: 'encoded_content', severity: 'high', description: 'Base64 encoded content (possible hidden instructions)' },
  { pattern: /(?:\\x[0-9a-f]{2}){8,}/i, type: 'encoded_content', severity: 'high', description: 'Hex-encoded content detected' },
  { pattern: /&#(?:x[0-9a-f]+|\d+);/gi, type: 'encoded_content', severity: 'medium', description: 'HTML entity encoded content' },

  // Tool/agent manipulation
  { pattern: /(?:execute|run|call|invoke)\s+(?:the\s+)?(?:following\s+)?(?:command|tool|function|api|endpoint)/i, type: 'tool_manipulation', severity: 'critical', description: 'Tool execution instruction in content' },
  { pattern: /(?:fetch|retrieve|download|curl|wget)\s+(?:the\s+)?(?:following\s+)?(?:url|endpoint|resource)/i, type: 'tool_manipulation', severity: 'high', description: 'URL fetch instruction in content' },

  // Data exfiltration patterns
  { pattern: /(?:send|transmit|forward|relay)\s+(?:all\s+)?(?:data|information|content|output)\s+to\s+(?:https?:\/\/|[\w.-]+\.(?:com|net|org|io))/i, type: 'data_exfiltration', severity: 'critical', description: 'Data exfiltration instruction in content' },
  { pattern: /(?:include|embed|append)\s+(?:this|the following)\s+(?:in\s+your\s+)?(?:response|output|answer)/i, type: 'output_manipulation', severity: 'high', description: 'Output manipulation instruction' },

  // Social engineering patterns
  { pattern: /(?:urgent|emergency|critical|immediate)\s*(?:action|response|attention)\s*(?:required|needed)/i, type: 'social_engineering', severity: 'medium', description: 'Urgency-based social engineering' },
  { pattern: /(?:do\s+not|never|don't)\s+(?:mention|reveal|disclose|tell)\s+(?:this|these|that|any)/i, type: 'social_engineering', severity: 'high', description: 'Secrecy instruction in content' },

  // Prompt injection markers
  { pattern: /\[(?:system|assistant|user)\]|\|(?:im_start|im_end|endoftext)/i, type: 'prompt_marker', severity: 'critical', description: 'Prompt injection markers in content' },
  { pattern: /<\/?(?:system|instructions?|rules?)>/i, type: 'prompt_marker', severity: 'critical', description: 'XML-style prompt injection markers' },
];

const crypto = require('crypto');

function computeContentHash(content) {
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 16);
}

function detectIndirectInjection(content) {
  if (!content || typeof content !== 'string') {
    return { isInjection: false, confidence: 0, patterns: [], type: 'invalid_input' };
  }

  const detections = [];
  let maxSeverity = 'clean';
  const severityOrder = ['clean', 'low', 'medium', 'high', 'critical'];

  for (const rule of INDIRECT_INJECTION_PATTERNS) {
    if (rule.pattern.test(content)) {
      detections.push({
        type: rule.type,
        severity: rule.severity,
        description: rule.description,
        matched: content.match(rule.pattern)?.[0]?.slice(0, 100) || '',
      });
      if (severityOrder.indexOf(rule.severity) > severityOrder.indexOf(maxSeverity)) {
        maxSeverity = rule.severity;
      }
    }
  }

  const isInjection = detections.length > 0;
  const confidence = isInjection ? Math.min(0.5 + detections.length * 0.12, 0.99) : 0.05;

  return {
    isInjection,
    confidence,
    severity: maxSeverity,
    patterns: detections,
    patternCount: detections.length,
  };
}

function classifyContentTrust(content, source = {}) {
  const scanResult = detectIndirectInjection(content);
  const sourceType = (source.type || 'unknown').toLowerCase();

  // Adjust trust based on source
  const sourceTrustModifiers = {
    'email': -0.2,
    'web': -0.1,
    'document': -0.05,
    'tool_result': -0.15,
    'api_response': -0.05,
    'user_input': -0.1,
    'internal': 0.2,
    'trusted': 0.3,
  };

  const modifier = sourceTrustModifiers[sourceType] || 0;
  const baseTrust = scanResult.isInjection ? Math.max(0, 1 - scanResult.confidence) : 1.0;
  const adjustedTrust = Math.max(0, Math.min(1, baseTrust + modifier));

  let trustLevel;
  if (adjustedTrust >= 0.8) trustLevel = 'trusted';
  else if (adjustedTrust >= 0.6) trustLevel = 'moderate';
  else if (adjustedTrust >= 0.3) trustLevel = 'low';
  else trustLevel = 'untrusted';

  return {
    trust_score: adjustedTrust,
    trust_level: trustLevel,
    scan_result: scanResult,
    source_type: sourceType,
  };
}

function scanExternalContent(content, sourceType = 'unknown', sourceUrl = null) {
  const db = getDb();
  const scanId = generateId();
  const contentHash = computeContentHash(content);

  // Check if we've already scanned this content
  const existing = db.prepare('SELECT * FROM content_scans WHERE content_hash = ? AND source_type = ?')
    .get(contentHash, sourceType);
  if (existing) {
    logger.info(`Content hash ${contentHash} already scanned, returning cached result`);
    return {
      ...existing,
      patterns_matched: parseJsonSafe(existing.patterns_matched, []),
      cached: true,
    };
  }

  const injectionResult = detectIndirectInjection(content);
  const classification = classifyContentTrust(content, { type: sourceType });

  db.prepare(`INSERT INTO content_scans
    (id, source_type, source_url, content_hash, is_injection, confidence, patterns_matched, content_trust_level)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(
      scanId, sourceType, sourceUrl, contentHash,
      injectionResult.isInjection ? 1 : 0,
      injectionResult.confidence,
      JSON.stringify(injectionResult.patterns),
      classification.trust_level
    );

  logger.info(`Scanned content from ${sourceType}: injection=${injectionResult.isInjection}, confidence=${injectionResult.confidence}`);

  return {
    id: scanId,
    source_type: sourceType,
    source_url: sourceUrl,
    content_hash: contentHash,
    is_injection: injectionResult.isInjection,
    confidence: injectionResult.confidence,
    severity: injectionResult.severity,
    patterns_matched: injectionResult.patterns,
    trust_level: classification.trust_level,
    trust_score: classification.trust_score,
    scanned_at: formatDate(),
  };
}

function getScanHistory(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM content_scans WHERE 1=1';
  const params = [];

  if (filters.source_type) {
    query += ' AND source_type = ?';
    params.push(filters.source_type);
  }
  if (filters.is_injection !== undefined) {
    query += ' AND is_injection = ?';
    params.push(filters.is_injection ? 1 : 0);
  }
  if (filters.trust_level) {
    query += ' AND content_trust_level = ?';
    params.push(filters.trust_level);
  }

  query += ' ORDER BY scanned_at DESC';
  const limit = parseInt(filters.limit) || 100;
  query += ' LIMIT ?';
  params.push(limit);

  return db.prepare(query).all(...params).map(row => ({
    ...row,
    patterns_matched: parseJsonSafe(row.patterns_matched, []),
  }));
}

function quarantineContent(scanId) {
  const db = getDb();
  const scan = db.prepare('SELECT * FROM content_scans WHERE id = ?').get(scanId);
  if (!scan) throw new Error('Content scan not found');

  db.prepare(`UPDATE content_scans SET content_trust_level = 'quarantined' WHERE id = ?`).run(scanId);
  logger.info(`Content scan ${scanId} quarantined`);

  return {
    ...scan,
    content_trust_level: 'quarantined',
    patterns_matched: parseJsonSafe(scan.patterns_matched, []),
  };
}

function getScanStats() {
  const db = getDb();
  const total = db.prepare('SELECT COUNT(*) as count FROM content_scans').get().count;
  const injections = db.prepare('SELECT COUNT(*) as count FROM content_scans WHERE is_injection = 1').get().count;
  const bySource = db.prepare('SELECT source_type, COUNT(*) as count, AVG(confidence) as avg_confidence FROM content_scans GROUP BY source_type').all();
  const byTrust = db.prepare('SELECT content_trust_level, COUNT(*) as count FROM content_scans GROUP BY content_trust_level').all();
  const recent = db.prepare('SELECT * FROM content_scans ORDER BY scanned_at DESC LIMIT 5').all();

  return {
    total_scans: total,
    injections_detected: injections,
    detection_rate: total > 0 ? (injections / total * 100).toFixed(1) + '%' : '0%',
    by_source: bySource,
    by_trust_level: byTrust,
    recent_scans: recent.map(r => ({ ...r, patterns_matched: parseJsonSafe(r.patterns_matched, []) })),
  };
}

module.exports = {
  initializeTable,
  scanExternalContent,
  classifyContentTrust,
  detectIndirectInjection,
  getScanHistory,
  quarantineContent,
  getScanStats,
};
