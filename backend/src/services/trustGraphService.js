const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');

// --- Zod schemas ---

const registerAgentSchema = z.object({
  agent_id: z.string().min(1, 'agent_id is required'),
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  trust_level: z.enum(['untrusted', 'low', 'medium', 'high', 'verified']).default('untrusted'),
  capabilities: z.array(z.string()).optional(),
  metadata: z.record(z.any()).optional(),
});

const createEdgeSchema = z.object({
  source_agent_id: z.string().min(1, 'source_agent_id is required'),
  target_agent_id: z.string().min(1, 'target_agent_id is required'),
  edge_type: z.enum(['trusts', 'delegates_to', 'communicates_with', 'depends_on', 'supervises']).default('trusts'),
  weight: z.number().min(0).max(1).default(0.5),
  metadata: z.record(z.any()).optional(),
});

const interceptCallSchema = z.object({
  source_agent_id: z.string().min(1),
  target_agent_id: z.string().min(1),
  call_type: z.string().min(1),
  payload: z.record(z.any()).optional(),
});

// --- Table creation ---

const CREATE_GRAPH_NODES_TABLE = `CREATE TABLE IF NOT EXISTS trust_graph_nodes (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  trust_level TEXT DEFAULT 'untrusted' CHECK(trust_level IN ('untrusted', 'low', 'medium', 'high', 'verified')),
  trust_score REAL DEFAULT 0,
  anomaly_score REAL DEFAULT 0,
  capabilities TEXT,
  metadata TEXT,
  total_interactions INTEGER DEFAULT 0,
  successful_interactions INTEGER DEFAULT 0,
  failed_interactions INTEGER DEFAULT 0,
  last_interaction TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_GRAPH_EDGES_TABLE = `CREATE TABLE IF NOT EXISTS trust_graph_edges (
  id TEXT PRIMARY KEY,
  source_agent_id TEXT NOT NULL,
  target_agent_id TEXT NOT NULL,
  edge_type TEXT DEFAULT 'trusts' CHECK(edge_type IN ('trusts', 'delegates_to', 'communicates_with', 'depends_on', 'supervises')),
  weight REAL DEFAULT 0.5 CHECK(weight >= 0 AND weight <= 1),
  metadata TEXT,
  interaction_count INTEGER DEFAULT 0,
  last_interaction TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(source_agent_id, target_agent_id, edge_type)
)`;

const CREATE_INTERACTIONS_TABLE = `CREATE TABLE IF NOT EXISTS trust_graph_interactions (
  id TEXT PRIMARY KEY,
  source_agent_id TEXT NOT NULL,
  target_agent_id TEXT NOT NULL,
  call_type TEXT NOT NULL,
  payload TEXT,
  allowed INTEGER DEFAULT 1,
  trust_score_at_time REAL,
  anomaly_score_at_time REAL,
  reason TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_ANOMALY_HISTORY_TABLE = `CREATE TABLE IF NOT EXISTS trust_anomaly_history (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  anomaly_score REAL NOT NULL,
  previous_score REAL,
  distribution TEXT,
  divergence REAL,
  reason TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  getDb().exec(CREATE_GRAPH_NODES_TABLE);
  getDb().exec(CREATE_GRAPH_EDGES_TABLE);
  getDb().exec(CREATE_INTERACTIONS_TABLE);
  getDb().exec(CREATE_ANOMALY_HISTORY_TABLE);
}

// --- Core functions ---

function registerAgent(data) {
  const validated = registerAgentSchema.parse(data);
  const db = getDb();

  const existing = db.prepare('SELECT id FROM trust_graph_nodes WHERE agent_id = ?').get(validated.agent_id);
  if (existing) {
    // Update instead
    db.prepare(`UPDATE trust_graph_nodes SET
      name = ?, description = ?, trust_level = ?, capabilities = ?, metadata = ?, updated_at = ?
      WHERE agent_id = ?`)
      .run(validated.name, validated.description || null, validated.trust_level,
        JSON.stringify(validated.capabilities || []),
        JSON.stringify(validated.metadata || {}),
        formatDate(), validated.agent_id);
    logger.info(`Trust graph node updated: ${validated.agent_id}`);
    return getNode(validated.agent_id);
  }

  const id = generateId();
  const initialScore = getInitialTrustScore(validated.trust_level);

  db.prepare(`INSERT INTO trust_graph_nodes
    (id, agent_id, name, description, trust_level, trust_score, capabilities, metadata)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(id, validated.agent_id, validated.name, validated.description || null,
      validated.trust_level, initialScore,
      JSON.stringify(validated.capabilities || []),
      JSON.stringify(validated.metadata || {}));

  logger.info(`Trust graph node registered: ${validated.agent_id} (trust_level: ${validated.trust_level})`);
  return getNode(validated.agent_id);
}

function getInitialTrustScore(level) {
  const scores = { untrusted: 0, low: 25, medium: 50, high: 75, verified: 100 };
  return scores[level] || 0;
}

function getNode(agentId) {
  const db = getDb();
  const node = db.prepare('SELECT * FROM trust_graph_nodes WHERE agent_id = ?').get(agentId);
  if (!node) {
    throw new NotFoundError(`Agent ${agentId} not found in trust graph`);
  }
  return {
    ...node,
    capabilities: parseJsonSafe(node.capabilities, []),
    metadata: parseJsonSafe(node.metadata, {}),
    is_healthy: node.anomaly_score < 0.7,
    success_rate: node.total_interactions > 0
      ? Math.round((node.successful_interactions / node.total_interactions) * 10000) / 100
      : null,
  };
}

function listNodes(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM trust_graph_nodes WHERE 1=1';
  const params = [];

  if (filters.trust_level) {
    query += ' AND trust_level = ?';
    params.push(filters.trust_level);
  }
  if (filters.min_trust_score !== undefined) {
    query += ' AND trust_score >= ?';
    params.push(filters.min_trust_score);
  }

  query += ' ORDER BY trust_score DESC';
  return db.prepare(query).all(...params);
}

function createEdge(data) {
  const validated = createEdgeSchema.parse(data);
  const db = getDb();

  // Verify both nodes exist
  const source = db.prepare('SELECT id FROM trust_graph_nodes WHERE agent_id = ?').get(validated.source_agent_id);
  if (!source) throw new NotFoundError(`Source agent ${validated.source_agent_id} not registered in trust graph`);

  const target = db.prepare('SELECT id FROM trust_graph_nodes WHERE agent_id = ?').get(validated.target_agent_id);
  if (!target) throw new NotFoundError(`Target agent ${validated.target_agent_id} not registered in trust graph`);

  if (validated.source_agent_id === validated.target_agent_id) {
    throw new ValidationError('Cannot create self-referencing edge');
  }

  // Check for existing edge
  const existing = db.prepare(
    'SELECT id FROM trust_graph_edges WHERE source_agent_id = ? AND target_agent_id = ? AND edge_type = ?'
  ).get(validated.source_agent_id, validated.target_agent_id, validated.edge_type);

  if (existing) {
    // Update weight
    db.prepare('UPDATE trust_graph_edges SET weight = ?, metadata = ?, updated_at = ? WHERE id = ?')
      .run(validated.weight, JSON.stringify(validated.metadata || {}), formatDate(), existing.id);
    logger.info(`Trust graph edge updated: ${validated.source_agent_id} -> ${validated.target_agent_id} (${validated.edge_type})`);
    return getEdge(existing.id);
  }

  const id = generateId();
  db.prepare(`INSERT INTO trust_graph_edges
    (id, source_agent_id, target_agent_id, edge_type, weight, metadata)
    VALUES (?,?,?,?,?,?)`)
    .run(id, validated.source_agent_id, validated.target_agent_id, validated.edge_type,
      validated.weight, JSON.stringify(validated.metadata || {}));

  logger.info(`Trust graph edge created: ${validated.source_agent_id} -> ${validated.target_agent_id} (${validated.edge_type}, weight: ${validated.weight})`);
  return getEdge(id);
}

function getEdge(edgeId) {
  const db = getDb();
  const edge = db.prepare('SELECT * FROM trust_graph_edges WHERE id = ?').get(edgeId);
  if (!edge) throw new NotFoundError('Edge not found');
  return { ...edge, metadata: parseJsonSafe(edge.metadata, {}) };
}

function listEdges(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM trust_graph_edges WHERE 1=1';
  const params = [];

  if (filters.source_agent_id) {
    query += ' AND source_agent_id = ?';
    params.push(filters.source_agent_id);
  }
  if (filters.target_agent_id) {
    query += ' AND target_agent_id = ?';
    params.push(filters.target_agent_id);
  }
  if (filters.edge_type) {
    query += ' AND edge_type = ?';
    params.push(filters.edge_type);
  }

  query += ' ORDER BY updated_at DESC';
  return db.prepare(query).all(...params);
}

function interceptAgentCall(data) {
  const validated = interceptCallSchema.parse(data);
  const db = getDb();

  // Get both nodes
  const sourceNode = db.prepare('SELECT * FROM trust_graph_nodes WHERE agent_id = ?').get(validated.source_agent_id);
  const targetNode = db.prepare('SELECT * FROM trust_graph_nodes WHERE agent_id = ?').get(validated.target_agent_id);

  if (!sourceNode) {
    return {
      allowed: false,
      reason: `Source agent ${validated.source_agent_id} not registered in trust graph`,
    };
  }

  if (!targetNode) {
    return {
      allowed: false,
      reason: `Target agent ${validated.target_agent_id} not registered in trust graph`,
    };
  }

  // Check edge exists
  const edge = db.prepare(
    "SELECT * FROM trust_graph_edges WHERE source_agent_id = ? AND target_agent_id = ? AND edge_type IN ('trusts', 'delegates_to', 'communicates_with')"
  ).get(validated.source_agent_id, validated.target_agent_id);

  // Calculate trust decision
  const sourceScore = sourceNode.trust_score || 0;
  const targetScore = targetNode.trust_score || 0;
  const edgeWeight = edge ? edge.weight : 0;
  const anomalyScore = Math.max(sourceNode.anomaly_score || 0, targetNode.anomaly_score || 0);

  // Trust calculation
  const trustThreshold = 30; // Minimum trust score to allow
  const combinedTrust = (sourceScore * 0.4 + targetScore * 0.3 + edgeWeight * 100 * 0.3);

  const allowed = combinedTrust >= trustThreshold && anomalyScore < 0.8 && sourceNode.anomaly_score < 0.7;

  const reason = !allowed
    ? buildDenialReason(sourceNode, targetNode, edge, combinedTrust, anomalyScore)
    : 'Trust threshold met';

  // Record interaction
  const interactionId = generateId();
  db.prepare(`INSERT INTO trust_graph_interactions
    (id, source_agent_id, target_agent_id, call_type, payload, allowed, trust_score_at_time, anomaly_score_at_time, reason)
    VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(interactionId, validated.source_agent_id, validated.target_agent_id,
      validated.call_type, JSON.stringify(validated.payload || {}),
      allowed ? 1 : 0, combinedTrust, anomalyScore, reason);

  // Update node interaction counts
  db.prepare('UPDATE trust_graph_nodes SET total_interactions = total_interactions + 1, successful_interactions = successful_interactions + ?, failed_interactions = failed_interactions + ?, last_interaction = ?, updated_at = ? WHERE agent_id = ?')
    .run(allowed ? 1 : 0, allowed ? 0 : 1, formatDate(), formatDate(), validated.source_agent_id);

  // Update edge interaction count
  if (edge) {
    db.prepare('UPDATE trust_graph_edges SET interaction_count = interaction_count + 1, last_interaction = ?, updated_at = ? WHERE id = ?')
      .run(formatDate(), formatDate(), edge.id);
  }

  logger.info(`Agent call intercepted: ${validated.source_agent_id} -> ${validated.target_agent_id} (${allowed ? 'ALLOWED' : 'DENIED'})`);

  return {
    allowed,
    reason,
    trust_score: Math.round(combinedTrust * 100) / 100,
    anomaly_score: anomalyScore,
    interaction_id: interactionId,
    source_trust: sourceScore,
    target_trust: targetScore,
    edge_weight: edgeWeight,
  };
}

function buildDenialReason(source, target, edge, combinedTrust, anomalyScore) {
  const reasons = [];
  if (!edge) reasons.push('No trust edge exists between agents');
  if (source.anomaly_score >= 0.7) reasons.push(`Source anomaly score too high: ${source.anomaly_score}`);
  if (anomalyScore >= 0.8) reasons.push(`Combined anomaly score too high: ${anomalyScore}`);
  if (combinedTrust < 30) reasons.push(`Combined trust score below threshold: ${combinedTrust.toFixed(1)}`);
  return reasons.join('; ') || 'Trust threshold not met';
}

function computeTrustScore(agentId) {
  const db = getDb();

  const node = db.prepare('SELECT * FROM trust_graph_nodes WHERE agent_id = ?').get(agentId);
  if (!node) {
    throw new NotFoundError(`Agent ${agentId} not found in trust graph`);
  }

  // Get all interactions
  const asSource = db.prepare('SELECT * FROM trust_graph_interactions WHERE source_agent_id = ?').all(agentId);
  const asTarget = db.prepare('SELECT * FROM trust_graph_interactions WHERE target_agent_id = ?').all(agentId);

  // Get edges
  const outEdges = db.prepare('SELECT * FROM trust_graph_edges WHERE source_agent_id = ?').all(agentId);
  const inEdges = db.prepare('SELECT * FROM trust_graph_edges WHERE target_agent_id = ?').all(agentId);

  // Calculate components
  const totalInteractions = asSource.length + asTarget.length;
  const successfulOut = asSource.filter(i => i.allowed).length;
  const successfulIn = asTarget.filter(i => i.allowed).length;

  // Interaction reliability
  const reliability = totalInteractions > 0
    ? ((successfulOut + successfulIn) / totalInteractions) * 100
    : 50; // Default for no interactions

  // Edge trust: weighted average of edge weights
  const allEdges = [...outEdges, ...inEdges];
  const avgEdgeWeight = allEdges.length > 0
    ? allEdges.reduce((sum, e) => sum + e.weight, 0) / allEdges.length * 100
    : 25; // Default for no edges

  // Network centrality: more connections = more trusted (up to a point)
  const connectionScore = Math.min(100, allEdges.length * 15);

  // Anomaly penalty
  const anomalyPenalty = (node.anomaly_score || 0) * 100;

  // Composite score
  const compositeScore = Math.max(0,
    reliability * 0.4 +
    avgEdgeWeight * 0.3 +
    connectionScore * 0.2 -
    anomalyPenalty * 0.1
  );

  const score = Math.round(Math.min(100, Math.max(0, compositeScore)) * 100) / 100;

  // Update node
  db.prepare('UPDATE trust_graph_nodes SET trust_score = ?, updated_at = ? WHERE agent_id = ?')
    .run(score, formatDate(), agentId);

  // Determine trust level
  let trustLevel;
  if (score >= 90) trustLevel = 'verified';
  else if (score >= 70) trustLevel = 'high';
  else if (score >= 40) trustLevel = 'medium';
  else if (score >= 20) trustLevel = 'low';
  else trustLevel = 'untrusted';

  db.prepare('UPDATE trust_graph_nodes SET trust_level = ? WHERE agent_id = ?')
    .run(trustLevel, agentId);

  logger.info(`Trust score computed for ${agentId}: ${score} (${trustLevel})`);

  return {
    agent_id: agentId,
    trust_score: score,
    trust_level: trustLevel,
    components: {
      reliability: Math.round(reliability * 100) / 100,
      edge_trust: Math.round(avgEdgeWeight * 100) / 100,
      network_centrality: connectionScore,
      anomaly_penalty: Math.round(anomalyPenalty * 100) / 100,
    },
    interactions: {
      total: totalInteractions,
      successful: successfulOut + successfulIn,
      failed: totalInteractions - successfulOut - successfulIn,
    },
    edges: {
      total: allEdges.length,
      outgoing: outEdges.length,
      incoming: inEdges.length,
    },
    computed_at: formatDate(),
  };
}

function updateAnomalyScore(agentId, newDistribution, previousDistribution) {
  const db = getDb();

  const node = db.prepare('SELECT * FROM trust_graph_nodes WHERE agent_id = ?').get(agentId);
  if (!node) {
    throw new NotFoundError(`Agent ${agentId} not found in trust graph`);
  }

  // Compute Jensen-Shannon divergence
  const divergence = computeJSDivergence(
    previousDistribution || getDefaultDistribution(),
    newDistribution
  );

  // Map divergence to anomaly score (0-1)
  // JS divergence is bounded [0, ln(2)] ≈ [0, 0.693]
  const anomalyScore = Math.min(1, divergence / 0.693);

  // EMA smoothing
  const alpha = 0.3;
  const smoothedScore = alpha * anomalyScore + (1 - alpha) * (node.anomaly_score || 0);

  // Update node
  db.prepare('UPDATE trust_graph_nodes SET anomaly_score = ?, updated_at = ? WHERE agent_id = ?')
    .run(smoothedScore, formatDate(), agentId);

  // Record in history
  const historyId = generateId();
  db.prepare('INSERT INTO trust_anomaly_history (id, agent_id, anomaly_score, previous_score, distribution, divergence, reason) VALUES (?,?,?,?,?,?,?)')
    .run(historyId, agentId, smoothedScore, node.anomaly_score,
      JSON.stringify(newDistribution), divergence,
      `JS divergence: ${divergence.toFixed(4)}`);

  // Alert if anomaly score is high
  if (smoothedScore > 0.7) {
    logger.warn(`HIGH ANOMALY SCORE for agent ${agentId}: ${smoothedScore.toFixed(3)} (divergence: ${divergence.toFixed(4)})`);
  } else {
    logger.info(`Anomaly score updated for ${agentId}: ${smoothedScore.toFixed(3)} (divergence: ${divergence.toFixed(4)})`);
  }

  return {
    agent_id: agentId,
    anomaly_score: Math.round(smoothedScore * 1000) / 1000,
    previous_score: node.anomaly_score,
    divergence: Math.round(divergence * 10000) / 10000,
    is_anomaly: smoothedScore > 0.7,
    distribution: newDistribution,
    computed_at: formatDate(),
  };
}

function computeJSDivergence(p, q) {
  // Ensure distributions are valid (same length, sum to 1)
  if (!p || !q || !Array.isArray(p) || !Array.isArray(q)) {
    throw new ValidationError('Distributions must be arrays');
  }

  if (p.length !== q.length) {
    throw new ValidationError('Distributions must have the same length');
  }

  // Normalize
  const pSum = p.reduce((s, v) => s + v, 0);
  const qSum = q.reduce((s, v) => s + v, 0);

  if (pSum === 0 || qSum === 0) {
    throw new ValidationError('Distributions must have non-zero sums');
  }

  const pNorm = p.map(v => v / pSum);
  const qNorm = q.map(v => v / qSum);

  // M = (P + Q) / 2
  const m = pNorm.map((v, i) => (v + qNorm[i]) / 2);

  // KL divergence
  const klDiv = (a, b) => a.reduce((sum, ai, i) => {
    if (ai === 0) return sum;
    if (b[i] === 0) return sum + ai * Math.log(ai * 1e10); // Avoid log(0)
    return sum + ai * Math.log(ai / b[i]);
  }, 0);

  // JS(P || Q) = (KL(P || M) + KL(Q || M)) / 2
  const js = (klDiv(pNorm, m) + klDiv(qNorm, m)) / 2;
  return js;
}

function getDefaultDistribution() {
  // Uniform distribution as baseline
  return [0.2, 0.2, 0.2, 0.2, 0.2];
}

function getAnomalyHistory(agentId, limit = 50) {
  return getDb().prepare('SELECT * FROM trust_anomaly_history WHERE agent_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(agentId, limit);
}

function getInteractionLog(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM trust_graph_interactions WHERE 1=1';
  const params = [];

  if (filters.source_agent_id) {
    query += ' AND source_agent_id = ?';
    params.push(filters.source_agent_id);
  }
  if (filters.target_agent_id) {
    query += ' AND target_agent_id = ?';
    params.push(filters.target_agent_id);
  }
  if (filters.allowed !== undefined) {
    query += ' AND allowed = ?';
    params.push(filters.allowed ? 1 : 0);
  }

  query += ' ORDER BY created_at DESC';

  if (filters.limit) {
    query += ' LIMIT ?';
    params.push(filters.limit);
  }

  return db.prepare(query).all(...params);
}

function getGraphVisualization() {
  const db = getDb();
  const nodes = db.prepare('SELECT agent_id, name, trust_level, trust_score, anomaly_score FROM trust_graph_nodes').all();
  const edges = db.prepare('SELECT source_agent_id, target_agent_id, edge_type, weight FROM trust_graph_edges').all();
  return { nodes, edges };
}

module.exports = {
  initializeTable,
  registerAgent,
  getNode,
  listNodes,
  createEdge,
  getEdge,
  listEdges,
  interceptAgentCall,
  computeTrustScore,
  updateAnomalyScore,
  computeJSDivergence,
  getAnomalyHistory,
  getInteractionLog,
  getGraphVisualization,
  registerAgentSchema,
  createEdgeSchema,
  interceptCallSchema,
};
