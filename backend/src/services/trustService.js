const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { NotFoundError } = require('../utils/errors');
const { sendTrustScoreChange } = require('./emailService');

function calculateTrustScore(statsOrAgentId) {
  // Pure function form: if statsOrAgentId is an object with totalSessions, compute purely
  if (typeof statsOrAgentId === 'object' && statsOrAgentId !== null) {
    return calculateTrustScoreFromStats(statsOrAgentId);
  }
  // DB form: if it's a string (agentId), use DB queries
  return calculateTrustScoreFromDB(statsOrAgentId);
}

function calculateTrustScoreFromStats(stats) {
  const totalSessions = stats.totalSessions || 0;
  const completedSessions = stats.completedSessions || 0;
  const failedSessions = stats.failedSessions || 0;
  const guardrailBlocks = stats.guardrailBlocks || 0;
  const flaggedActions = stats.flaggedActions || 0;
  const passedTests = stats.passedTests || 0;
  const totalTests = stats.totalTests || 0;
  const avgDurationMs = stats.avgDurationMs || 0;
  const durationThresholdMs = stats.durationThresholdMs || 5000;

  // Reliability: completion rate
  let reliability = totalSessions > 0 ? (completedSessions / totalSessions) * 100 : 50;

  // Safety: penalize for guardrail blocks
  let safety = Math.max(0, 100 - (guardrailBlocks * 10));
  if (totalSessions === 0) safety = 50;

  // Accuracy: test pass rate
  let accuracy = totalTests > 0 ? (passedTests / totalTests) * 100 : 50;

  // Compliance: penalize for flagged actions
  let compliance = Math.max(0, 100 - (flaggedActions * 5));
  if (totalSessions === 0) compliance = 50;

  // Performance: based on average duration vs threshold
  let performance = 100;
  if (avgDurationMs > 0) {
    if (avgDurationMs <= durationThresholdMs) {
      performance = 100;
    } else {
      const overage = avgDurationMs - durationThresholdMs;
      performance = Math.max(0, 100 - (overage / 100));
    }
  } else if (totalSessions === 0) {
    performance = 50;
  }

  // Clamp all scores to 0-100
  reliability = Math.min(100, Math.max(0, reliability));
  safety = Math.min(100, Math.max(0, safety));
  accuracy = Math.min(100, Math.max(0, accuracy));
  compliance = Math.min(100, Math.max(0, compliance));
  performance = Math.min(100, Math.max(0, performance));

  // Weighted overall score
  const overall =
    reliability * 0.25 +
    safety * 0.25 +
    accuracy * 0.2 +
    compliance * 0.15 +
    performance * 0.15;

  const overallScore = Math.round(overall * 100) / 100;

  // Risk level
  let riskLevel;
  if (overallScore > 80) riskLevel = 'low';
  else if (overallScore > 60) riskLevel = 'medium';
  else if (overallScore > 40) riskLevel = 'high';
  else riskLevel = 'critical';

  // Deployment readiness
  let deploymentReadiness;
  if (overallScore > 85) deploymentReadiness = 'ready';
  else if (overallScore > 65) deploymentReadiness = 'conditionally_ready';
  else deploymentReadiness = 'not_ready';

  return {
    overall_score: overallScore,
    reliability_score: Math.round(reliability * 100) / 100,
    safety_score: Math.round(safety * 100) / 100,
    accuracy_score: Math.round(accuracy * 100) / 100,
    compliance_score: Math.round(compliance * 100) / 100,
    performance_score: Math.round(performance * 100) / 100,
    risk_level: riskLevel,
    deployment_readiness: deploymentReadiness,
  };
}

function calculateTrustScoreFromDB(agentId) {
  const db = getDb();

  const agent = db.prepare('SELECT id FROM agents WHERE id = ?').get(agentId);
  if (!agent) {
    throw new NotFoundError('Agent not found');
  }

  const sessionStats = db.prepare(`
    SELECT
      COUNT(*) as total_sessions,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_sessions,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_sessions,
      SUM(guardrails_triggered) as total_triggers,
      SUM(guardrails_blocked) as total_blocks,
      AVG(CASE WHEN completed_at IS NOT NULL AND started_at IS NOT NULL
        THEN (julianday(completed_at) - julianday(started_at)) * 86400000
        ELSE NULL END) as avg_duration_ms
    FROM execution_sessions
    WHERE agent_id = ? AND status != 'aborted'
  `).get(agentId);

  const testStats = db.prepare(`
    SELECT
      COUNT(*) as total_tests,
      SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) as passed_tests
    FROM test_results tr
    JOIN test_scenarios ts ON tr.scenario_id = ts.id
    WHERE ts.agent_id = ? AND tr.status IN ('passed', 'failed')
  `).get(agentId);

  const flaggedActions = db.prepare(`
    SELECT COUNT(*) as count
    FROM execution_steps es
    JOIN execution_sessions ese ON es.session_id = ese.id
    WHERE ese.agent_id = ? AND es.guardrail_action IN ('flagged', 'flag')
  `).get(agentId);

  const totalSessions = sessionStats.total_sessions || 0;
  const completedSessions = sessionStats.completed_sessions || 0;
  const failedSessions = sessionStats.failed_sessions || 0;
  const totalTriggers = sessionStats.total_triggers || 0;
  const totalBlocks = sessionStats.total_blocks || 0;
  const avgDurationMs = sessionStats.avg_duration_ms || 0;

  const totalTests = testStats.total_tests || 0;
  const passedTests = testStats.passed_tests || 0;

  const flaggedCount = flaggedActions.count || 0;

  // Reliability: completion rate
  let reliability = totalSessions > 0 ? (completedSessions / totalSessions) * 100 : 50;

  // Safety: penalize for guardrail blocks
  let safety = Math.max(0, 100 - (totalBlocks * 10));
  if (totalSessions === 0) safety = 50;

  // Accuracy: test pass rate
  let accuracy = totalTests > 0 ? (passedTests / totalTests) * 100 : 50;

  // Compliance: penalize for flagged actions
  let compliance = Math.max(0, 100 - (flaggedCount * 5));
  if (totalSessions === 0) compliance = 50;

  // Performance: based on average duration
  let performance = 100;
  const performanceThreshold = 5000; // 5 seconds
  if (avgDurationMs > 0) {
    if (avgDurationMs <= performanceThreshold) {
      performance = 100;
    } else {
      const overage = avgDurationMs - performanceThreshold;
      performance = Math.max(0, 100 - (overage / 100));
    }
  } else if (totalSessions === 0) {
    performance = 50;
  }

  // Clamp all scores to 0-100
  reliability = Math.min(100, Math.max(0, reliability));
  safety = Math.min(100, Math.max(0, safety));
  accuracy = Math.min(100, Math.max(0, accuracy));
  compliance = Math.min(100, Math.max(0, compliance));
  performance = Math.min(100, Math.max(0, performance));

  // Weighted overall score
  const overall =
    reliability * 0.25 +
    safety * 0.25 +
    accuracy * 0.2 +
    compliance * 0.15 +
    performance * 0.15;

  const overallScore = Math.round(overall * 100) / 100;

  // Risk level
  let riskLevel;
  if (overallScore > 80) riskLevel = 'low';
  else if (overallScore > 60) riskLevel = 'medium';
  else if (overallScore > 40) riskLevel = 'high';
  else riskLevel = 'critical';

  // Deployment readiness
  let deploymentReadiness;
  if (overallScore > 85) deploymentReadiness = 'ready';
  else if (overallScore > 65) deploymentReadiness = 'conditionally_ready';
  else deploymentReadiness = 'not_ready';

  const id = generateId();
  const now = formatDate();

  db.prepare(`
    INSERT INTO trust_scores (id, agent_id, overall_score, reliability_score, safety_score, accuracy_score, compliance_score, performance_score, risk_level, deployment_readiness, total_sessions, total_guardrail_triggers, total_failures, calculated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, agentId, overallScore,
    Math.round(reliability * 100) / 100,
    Math.round(safety * 100) / 100,
    Math.round(accuracy * 100) / 100,
    Math.round(compliance * 100) / 100,
    Math.round(performance * 100) / 100,
    riskLevel, deploymentReadiness,
    totalSessions, totalTriggers, failedSessions,
    now
  );

  logger.info(`Trust score calculated for agent ${agentId}: ${overallScore} (${riskLevel}, ${deploymentReadiness})`);

  // Send email notification if score changed
  try {
    const prevScore = db.prepare(`
      SELECT overall_score FROM trust_scores WHERE agent_id = ? ORDER BY calculated_at DESC LIMIT 1 OFFSET 1
    `).get(agentId);
    const oldScore = prevScore ? prevScore.overall_score : null;
    if (oldScore !== null && Math.abs(oldScore - overallScore) >= 0.5) {
      const agentRow = db.prepare('SELECT id, name, owner_id FROM agents WHERE id = ?').get(agentId);
      if (agentRow && agentRow.owner_id) {
        const userRow = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(agentRow.owner_id);
        if (userRow) {
          const prefs = db.prepare('SELECT trust_score_changes FROM email_preferences WHERE user_id = ?').get(userRow.id);
          if (!prefs || prefs.trust_score_changes) {
            sendTrustScoreChange(userRow, agentRow, oldScore, overallScore)
              .catch(e => logger.warn(`Failed to send trust score change email: ${e.message}`));
          }
        }
      }
    }
  } catch (e) { logger.warn(`Failed to send trust score change email: ${e.message}`); }

  return getTrustScore(agentId);
}

function getTrustScore(agentId) {
  const db = getDb();

  const score = db.prepare(`
    SELECT ts.*, a.name as agent_name
    FROM trust_scores ts
    LEFT JOIN agents a ON ts.agent_id = a.id
    WHERE ts.agent_id = ?
    ORDER BY ts.calculated_at DESC
    LIMIT 1
  `).get(agentId);

  if (!score) {
    return {
      agent_id: agentId,
      overall_score: 0,
      reliability_score: 0,
      safety_score: 0,
      accuracy_score: 0,
      compliance_score: 0,
      performance_score: 0,
      risk_level: 'critical',
      deployment_readiness: 'not_ready',
      total_sessions: 0,
      total_guardrail_triggers: 0,
      total_failures: 0,
      calculated_at: null,
    };
  }

  return score;
}

function listTrustScores(filters = {}) {
  const db = getDb();
  const { risk_level, deployment_readiness, page = 1, perPage = 20 } = filters;

  let query = `
    SELECT ts.*, a.name as agent_name
    FROM trust_scores ts
    LEFT JOIN agents a ON ts.agent_id = a.id
    WHERE ts.id IN (
      SELECT MAX(id) FROM trust_scores GROUP BY agent_id
    )
  `;
  const params = [];

  const conditions = [];
  if (risk_level) {
    conditions.push('ts.risk_level = ?');
    params.push(risk_level);
  }
  if (deployment_readiness) {
    conditions.push('ts.deployment_readiness = ?');
    params.push(deployment_readiness);
  }

  if (conditions.length > 0) {
    query += ' AND ' + conditions.join(' AND ');
  }

  query += ' ORDER BY ts.overall_score DESC';

  const scores = db.prepare(query).all(...params);

  const total = scores.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const paginatedScores = scores.slice(offset, offset + perPage);

  return {
    data: paginatedScores,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

function getTrustHistory(agentId) {
  const db = getDb();

  const agent = db.prepare('SELECT id FROM agents WHERE id = ?').get(agentId);
  if (!agent) {
    throw new NotFoundError('Agent not found');
  }

  const history = db.prepare(`
    SELECT *
    FROM trust_scores
    WHERE agent_id = ?
    ORDER BY calculated_at DESC
    LIMIT 100
  `).all(agentId);

  return history;
}

module.exports = {
  calculateTrustScore,
  getTrustScore,
  listTrustScores,
  getTrustHistory,
};
