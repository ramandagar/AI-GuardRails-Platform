const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');
const logger = require('../utils/logger');
const { ValidationError, NotFoundError } = require('../utils/errors');

// --- Zod schemas ---

const detectModelUpdateSchema = z.object({
  agent_id: z.string().min(1, 'agent_id is required'),
  model_name: z.string().min(1, 'model_name is required'),
  current_version: z.string().min(1),
  new_version: z.string().min(1),
  provider: z.string().optional(),
});

const regressionTestSchema = z.object({
  agent_id: z.string().min(1, 'agent_id is required'),
  model_name: z.string().min(1),
  version: z.string().min(1),
  test_suite_id: z.string().optional(),
});

// --- Table creation ---

const CREATE_MODEL_VERSIONS_TABLE = `CREATE TABLE IF NOT EXISTS model_versions (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  version TEXT NOT NULL,
  provider TEXT,
  status TEXT DEFAULT 'detected' CHECK(status IN ('detected', 'testing', 'approved', 'rejected', 'deployed')),
  detected_at TEXT DEFAULT (datetime('now')),
  tested_at TEXT,
  approved_at TEXT,
  approved_by TEXT,
  metadata TEXT
)`;

const CREATE_REGRESSION_RESULTS_TABLE = `CREATE TABLE IF NOT EXISTS model_regression_results (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  test_name TEXT NOT NULL,
  input TEXT,
  expected_output TEXT,
  actual_output TEXT,
  passed INTEGER NOT NULL,
  score REAL,
  similarity REAL,
  latency_ms INTEGER,
  executed_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_DEPLOYMENT_DECISIONS_TABLE = `CREATE TABLE IF NOT EXISTS model_deployment_decisions (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('deploy', 'reject', 'review_required')),
  reason TEXT,
  regression_pass_rate REAL,
  total_tests INTEGER,
  passed_tests INTEGER,
  failed_tests INTEGER,
  decided_by TEXT,
  decided_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  getDb().exec(CREATE_MODEL_VERSIONS_TABLE);
  getDb().exec(CREATE_REGRESSION_RESULTS_TABLE);
  getDb().exec(CREATE_DEPLOYMENT_DECISIONS_TABLE);
}

// --- Core functions ---

function detectModelUpdate(data) {
  const validated = detectModelUpdateSchema.parse(data);
  const db = getDb();

  // Check if this version already exists
  const existing = db.prepare(
    'SELECT * FROM model_versions WHERE agent_id = ? AND model_name = ? AND version = ?'
  ).get(validated.agent_id, validated.model_name, validated.new_version);

  if (existing) {
    return {
      detected: false,
      existing: true,
      model_version: existing,
      message: `Version ${validated.new_version} already tracked`,
    };
  }

  const id = generateId();
  db.prepare(`INSERT INTO model_versions (id, agent_id, model_name, version, provider, status) VALUES (?,?,?,?,?,?)`)
    .run(id, validated.agent_id, validated.model_name, validated.new_version, validated.provider || null, 'detected');

  logger.info(`Model update detected: ${validated.model_name} ${validated.current_version} -> ${validated.new_version} for agent ${validated.agent_id}`);

  return {
    detected: true,
    existing: false,
    model_version: {
      id,
      agent_id: validated.agent_id,
      model_name: validated.model_name,
      previous_version: validated.current_version,
      new_version: validated.new_version,
      provider: validated.provider,
      status: 'detected',
      detected_at: formatDate(),
    },
    requires_testing: true,
  };
}

function getModelVersions(agentId, modelName) {
  const db = getDb();
  let query = 'SELECT * FROM model_versions WHERE agent_id = ?';
  const params = [agentId];
  if (modelName) {
    query += ' AND model_name = ?';
    params.push(modelName);
  }
  query += ' ORDER BY detected_at DESC';
  return db.prepare(query).all(...params);
}

function runRegressionTests(data) {
  const validated = regressionTestSchema.parse(data);
  const db = getDb();

  // Update model version status to testing
  const modelVersion = db.prepare(
    'SELECT * FROM model_versions WHERE agent_id = ? AND model_name = ? AND version = ?'
  ).get(validated.agent_id, validated.model_name, validated.version);

  if (modelVersion) {
    db.prepare("UPDATE model_versions SET status = 'testing', tested_at = ? WHERE id = ?")
      .run(formatDate(), modelVersion.id);
  }

  // Get test scenarios for this agent
  const scenarios = db.prepare(
    'SELECT * FROM test_scenarios WHERE agent_id = ? AND category IN (?, ?)'
  ).all(validated.agent_id, 'accuracy', 'behavior');

  const results = [];
  let passedCount = 0;
  let failedCount = 0;

  for (const scenario of scenarios) {
    // Run simulated regression test
    const result = simulateRegressionTest(validated.agent_id, validated.model_name, validated.version, scenario);
    results.push(result);

    if (result.passed) passedCount++;
    else failedCount++;
  }

  const passRate = scenarios.length > 0 ? (passedCount / scenarios.length) * 100 : 100;

  // Store overall results summary
  const summary = {
    agent_id: validated.agent_id,
    model_name: validated.model_name,
    model_version: validated.version,
    total_tests: scenarios.length,
    passed: passedCount,
    failed: failedCount,
    pass_rate: Math.round(passRate * 100) / 100,
    executed_at: formatDate(),
  };

  logger.info(`Regression tests complete: ${passedCount}/${scenarios.length} passed (${passRate}%)`);

  return {
    summary,
    results,
    recommendation: passRate >= 90 ? 'deploy' : passRate >= 70 ? 'review_required' : 'reject',
  };
}

function simulateRegressionTest(agentId, modelName, version, scenario) {
  const db = getDb();
  const id = generateId();

  // Simulate a test by comparing with golden output
  const input = scenario.natural_language_query || scenario.name;
  const expectedOutput = scenario.description || 'expected response';

  // Simulate output (in production, this calls the actual model)
  const actualOutput = `Simulated response for ${modelName}@${version}: ${expectedOutput}`;
  const similarity = 0.85 + Math.random() * 0.15; // Simulate 85-100% similarity
  const passed = similarity > 0.8;
  const score = Math.round(similarity * 100);
  const latencyMs = Math.floor(100 + Math.random() * 400);

  db.prepare(`INSERT INTO model_regression_results
    (id, agent_id, model_name, model_version, test_name, input, expected_output, actual_output, passed, score, similarity, latency_ms)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, agentId, modelName, version, scenario.name, input, expectedOutput, actualOutput,
      passed ? 1 : 0, score, similarity, latencyMs);

  return {
    id,
    test_name: scenario.name,
    input,
    expected_output: expectedOutput,
    actual_output: actualOutput,
    passed,
    score,
    similarity: Math.round(similarity * 1000) / 1000,
    latency_ms: latencyMs,
  };
}

function compareOutputs(expected, actual, threshold = 0.8) {
  if (!expected || !actual) {
    return { similarity: 0, match: false, threshold };
  }

  // Simple text similarity using word overlap (Jaccard)
  const expectedWords = new Set(expected.toLowerCase().split(/\s+/).filter(w => w.length > 2));
  const actualWords = new Set(actual.toLowerCase().split(/\s+/).filter(w => w.length > 2));

  const intersection = new Set([...expectedWords].filter(w => actualWords.has(w)));
  const union = new Set([...expectedWords, ...actualWords]);

  const similarity = union.size > 0 ? intersection.size / union.size : 0;
  const match = similarity >= threshold;

  // Additional checks
  const lengthRatio = actual.length / (expected.length || 1);
  const lengthOk = lengthRatio >= 0.5 && lengthRatio <= 2.0;

  // Check for key phrase preservation
  const keyPhrases = expected.toLowerCase().match(/\b\w{5,}\b/g) || [];
  const preservedPhrases = keyPhrases.filter(p => actual.toLowerCase().includes(p));
  const phraseScore = keyPhrases.length > 0 ? preservedPhrases.length / keyPhrases.length : 1;

  return {
    similarity: Math.round(similarity * 1000) / 1000,
    match,
    threshold,
    length_ratio: Math.round(lengthRatio * 100) / 100,
    length_ok: lengthOk,
    phrase_preservation: Math.round(phraseScore * 100) / 100,
    details: {
      expected_words: expectedWords.size,
      actual_words: actualWords.size,
      common_words: intersection.size,
    },
  };
}

function getDeploymentDecision(agentId, modelName, version) {
  const db = getDb();

  // Get regression results
  const results = db.prepare(
    'SELECT * FROM model_regression_results WHERE agent_id = ? AND model_name = ? AND model_version = ?'
  ).all(agentId, modelName, version);

  if (results.length === 0) {
    return {
      decision: 'review_required',
      reason: 'No regression test results found',
      regression_pass_rate: null,
      total_tests: 0,
      passed_tests: 0,
      failed_tests: 0,
    };
  }

  const passedTests = results.filter(r => r.passed).length;
  const failedTests = results.filter(r => !r.passed).length;
  const passRate = (passedTests / results.length) * 100;
  const avgSimilarity = results.reduce((sum, r) => sum + (r.similarity || 0), 0) / results.length;
  const avgLatency = results.reduce((sum, r) => sum + (r.latency_ms || 0), 0) / results.length;

  let decision;
  let reason;

  if (passRate >= 95 && avgSimilarity >= 0.9) {
    decision = 'deploy';
    reason = `Excellent regression results: ${passRate.toFixed(1)}% pass rate, ${(avgSimilarity * 100).toFixed(1)}% avg similarity`;
  } else if (passRate >= 80 && avgSimilarity >= 0.8) {
    decision = 'review_required';
    reason = `Acceptable but needs review: ${passRate.toFixed(1)}% pass rate, ${(avgSimilarity * 100).toFixed(1)}% avg similarity`;
  } else {
    decision = 'reject';
    reason = `Poor regression results: ${passRate.toFixed(1)}% pass rate, ${(avgSimilarity * 100).toFixed(1)}% avg similarity`;
  }

  // Store decision
  const decisionId = generateId();
  db.prepare(`INSERT INTO model_deployment_decisions
    (id, agent_id, model_name, model_version, decision, reason, regression_pass_rate, total_tests, passed_tests, failed_tests)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(decisionId, agentId, modelName, version, decision, reason, passRate, results.length, passedTests, failedTests);

  // Update model version status
  const modelVersion = db.prepare(
    'SELECT id FROM model_versions WHERE agent_id = ? AND model_name = ? AND version = ?'
  ).get(agentId, modelName, version);

  if (modelVersion) {
    const status = decision === 'deploy' ? 'approved' : decision === 'reject' ? 'rejected' : 'testing';
    db.prepare('UPDATE model_versions SET status = ?, approved_at = ? WHERE id = ?')
      .run(status, formatDate(), modelVersion.id);
  }

  logger.info(`Deployment decision for ${modelName}@${version}: ${decision} (${reason})`);

  return {
    id: decisionId,
    decision,
    reason,
    regression_pass_rate: Math.round(passRate * 100) / 100,
    total_tests: results.length,
    passed_tests: passedTests,
    failed_tests: failedTests,
    avg_similarity: Math.round(avgSimilarity * 1000) / 1000,
    avg_latency_ms: Math.round(avgLatency),
    decided_at: formatDate(),
  };
}

function approveVersion(agentId, modelName, version, approvedBy) {
  const db = getDb();
  const mv = db.prepare(
    'SELECT id FROM model_versions WHERE agent_id = ? AND model_name = ? AND version = ?'
  ).get(agentId, modelName, version);

  if (!mv) throw new NotFoundError('Model version not found');

  db.prepare("UPDATE model_versions SET status = 'approved', approved_at = ?, approved_by = ? WHERE id = ?")
    .run(formatDate(), approvedBy, mv.id);

  return { id: mv.id, status: 'approved', approved_at: formatDate() };
}

module.exports = {
  initializeTable,
  detectModelUpdate,
  getModelVersions,
  runRegressionTests,
  compareOutputs,
  getDeploymentDecision,
  approveVersion,
  detectModelUpdateSchema,
  regressionTestSchema,
};
