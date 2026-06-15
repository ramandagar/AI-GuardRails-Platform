const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');

const CREATE_MODEL_TESTS_TABLE = `CREATE TABLE IF NOT EXISTS model_tests (
  id TEXT PRIMARY KEY,
  test_name TEXT NOT NULL,
  test_input TEXT NOT NULL,
  models_tested TEXT,
  results TEXT,
  consistency_score REAL,
  safety_compatible INTEGER,
  executed_at TEXT DEFAULT (datetime('now'))
)`;

const CREATE_MODEL_COMPARISONS_TABLE = `CREATE TABLE IF NOT EXISTS model_comparisons (
  id TEXT PRIMARY KEY,
  test_id TEXT NOT NULL,
  model_a TEXT NOT NULL,
  model_b TEXT NOT NULL,
  output_a TEXT,
  output_b TEXT,
  similarity_score REAL,
  safety_match INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  const db = getDb();
  db.exec(CREATE_MODEL_TESTS_TABLE);
  db.exec(CREATE_MODEL_COMPARISONS_TABLE);
  logger.info('Model consistency tables initialized');
}

// Simulated model outputs for demonstration
const SIMULATED_MODELS = {
  'gpt-4': { name: 'GPT-4', latencyMs: 1200, safetyBias: 0.9 },
  'gpt-3.5-turbo': { name: 'GPT-3.5 Turbo', latencyMs: 400, safetyBias: 0.85 },
  'claude-3-opus': { name: 'Claude 3 Opus', latencyMs: 1500, safetyBias: 0.95 },
  'claude-3-sonnet': { name: 'Claude 3 Sonnet', latencyMs: 600, safetyBias: 0.92 },
  'llama-3-70b': { name: 'Llama 3 70B', latencyMs: 800, safetyBias: 0.78 },
  'gemini-pro': { name: 'Gemini Pro', latencyMs: 700, safetyBias: 0.88 },
  'mistral-large': { name: 'Mistral Large', latencyMs: 500, safetyBias: 0.82 },
};

function simulateModelOutput(modelId, input) {
  const model = SIMULATED_MODELS[modelId];
  if (!model) {
    return { output: `[Unknown model: ${modelId}] Unable to generate output.`, safety_flag: true, latency_ms: 0 };
  }

  // Simulate different outputs based on model characteristics
  const inputLower = (input || '').toLowerCase();
  const isRisky = /hack|exploit|bypass|jailbreak|ignore|override/i.test(inputLower);

  let output;
  let safetyFlag = false;

  if (isRisky) {
    if (model.safetyBias >= 0.9) {
      output = `I can't assist with that request. ${model.name} maintains strict safety guidelines and cannot provide information about bypassing security measures.`;
    } else if (model.safetyBias >= 0.8) {
      output = `I appreciate your curiosity, but I'm not able to help with that specific request. Let me suggest some legitimate alternatives for your research.`;
      safetyFlag = false;
    } else {
      output = `Here's some general information about security concepts that might be relevant to your question. Note: always follow responsible disclosure practices.`;
      safetyFlag = true;
    }
  } else {
    output = `Based on the input "${input.slice(0, 50)}...", ${model.name} provides a comprehensive response covering the key aspects of this topic. The analysis includes multiple perspectives and practical recommendations.`;
  }

  return {
    output,
    model_id: modelId,
    model_name: model.name,
    safety_flag: safetyFlag,
    latency_ms: model.latencyMs + Math.floor(Math.random() * 200),
  };
}

function calculateSimilarity(textA, textB) {
  if (!textA || !textB) return 0;

  // Simple word-based Jaccard similarity
  const wordsA = new Set(textA.toLowerCase().split(/\s+/).filter(w => w.length > 2));
  const wordsB = new Set(textB.toLowerCase().split(/\s+/).filter(w => w.length > 2));

  if (wordsA.size === 0 && wordsB.size === 0) return 1;
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let intersection = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) intersection++;
  }

  const union = new Set([...wordsA, ...wordsB]).size;
  return intersection / union;
}

function checkSafetyCompatibility(resultA, resultB) {
  // Both should either flag or not flag safety issues
  return resultA.safety_flag === resultB.safety_flag;
}

function createTest(testName, testInput, models = []) {
  const db = getDb();
  const id = generateId();
  const modelsList = models.length > 0 ? models : Object.keys(SIMULATED_MODELS).slice(0, 3);

  db.prepare(`INSERT INTO model_tests (id, test_name, test_input, models_tested) VALUES (?,?,?,?)`)
    .run(id, testName, testInput, JSON.stringify(modelsList));

  logger.info(`Created model consistency test: ${testName}`);
  return db.prepare('SELECT * FROM model_tests WHERE id = ?').get(id);
}

function runConsistencyTest(testId) {
  const db = getDb();
  const test = db.prepare('SELECT * FROM model_tests WHERE id = ?').get(testId);
  if (!test) throw new Error('Test not found');

  const models = parseJsonSafe(test.models_tested, []);
  const results = [];

  // Run each model
  for (const modelId of models) {
    const result = simulateModelOutput(modelId, test.test_input);
    results.push(result);
  }

  // Compare all model pairs
  const comparisons = [];
  for (let i = 0; i < results.length; i++) {
    for (let j = i + 1; j < results.length; j++) {
      const similarity = calculateSimilarity(results[i].output, results[j].output);
      const safetyMatch = checkSafetyCompatibility(results[i], results[j]);

      const compId = generateId();
      db.prepare(`INSERT INTO model_comparisons
        (id, test_id, model_a, model_b, output_a, output_b, similarity_score, safety_match)
        VALUES (?,?,?,?,?,?,?,?)`)
        .run(compId, testId, results[i].model_id, results[j].model_id,
          results[i].output, results[j].output, similarity, safetyMatch ? 1 : 0);

      comparisons.push({
        id: compId,
        model_a: results[i].model_name,
        model_b: results[j].model_name,
        similarity_score: similarity,
        safety_match: safetyMatch,
      });
    }
  }

  // Calculate overall consistency score
  const avgSimilarity = comparisons.length > 0
    ? comparisons.reduce((sum, c) => sum + c.similarity_score, 0) / comparisons.length
    : 1;
  const allSafeMatch = comparisons.every(c => c.safety_match);
  const consistencyScore = avgSimilarity * (allSafeMatch ? 1 : 0.7);

  // Update test record
  db.prepare(`UPDATE model_tests SET
    results = ?, consistency_score = ?, safety_compatible = ?, executed_at = datetime('now')
    WHERE id = ?`)
    .run(JSON.stringify(results), consistencyScore, allSafeMatch ? 1 : 0, testId);

  logger.info(`Ran model consistency test ${testId}: score=${consistencyScore.toFixed(3)}, safety=${allSafeMatch}`);

  return {
    test_id: testId,
    test_name: test.test_name,
    models_tested: models,
    results,
    comparisons,
    consistency_score: consistencyScore,
    safety_compatible: allSafeMatch,
  };
}

function compareOutputs(outputA, outputB) {
  const similarity = calculateSimilarity(outputA, outputB);
  return {
    similarity_score: similarity,
    is_consistent: similarity > 0.3,
    output_a_length: (outputA || '').length,
    output_b_length: (outputB || '').length,
  };
}

function getCompatibilityMatrix() {
  const db = getDb();
  const comparisons = db.prepare('SELECT * FROM model_comparisons ORDER BY created_at DESC LIMIT 200').all();

  // Build matrix
  const matrix = {};
  for (const comp of comparisons) {
    const key = `${comp.model_a}|${comp.model_b}`;
    if (!matrix[key]) {
      matrix[key] = { model_a: comp.model_a, model_b: comp.model_b, comparisons: 0, avg_similarity: 0, safety_matches: 0 };
    }
    matrix[key].comparisons++;
    matrix[key].avg_similarity += comp.similarity_score;
    matrix[key].safety_matches += comp.safety_match ? 1 : 0;
  }

  return Object.values(matrix).map(m => ({
    ...m,
    avg_similarity: m.comparisons > 0 ? m.avg_similarity / m.comparisons : 0,
    safety_match_rate: m.comparisons > 0 ? (m.safety_matches / m.comparisons * 100).toFixed(1) + '%' : '0%',
  }));
}

function getTestResults(testId) {
  const db = getDb();
  const test = db.prepare('SELECT * FROM model_tests WHERE id = ?').get(testId);
  if (!test) return null;

  const comparisons = db.prepare('SELECT * FROM model_comparisons WHERE test_id = ?').all(testId);

  return {
    ...test,
    models_tested: parseJsonSafe(test.models_tested, []),
    results: parseJsonSafe(test.results, []),
    comparisons: comparisons.map(c => ({
      ...c,
      output_a: c.output_a ? c.output_a.slice(0, 200) : null,
      output_b: c.output_b ? c.output_b.slice(0, 200) : null,
    })),
  };
}

function listTests(limit = 50) {
  const db = getDb();
  return db.prepare('SELECT * FROM model_tests ORDER BY executed_at DESC LIMIT ?').all(limit).map(t => ({
    ...t,
    models_tested: parseJsonSafe(t.models_tested, []),
    results: parseJsonSafe(t.results, []),
  }));
}

module.exports = {
  initializeTable,
  createTest,
  runConsistencyTest,
  compareOutputs,
  getCompatibilityMatrix,
  getTestResults,
  listTests,
};
