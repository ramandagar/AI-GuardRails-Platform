const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { ValidationError, NotFoundError } = require('../utils/errors');

// --- Zod schemas ---

const captureSnapshotSchema = z.object({
  session_id: z.string().min(1, 'session_id is required'),
  trigger: z.enum(['manual', 'guardrail_block', 'error', 'anomaly', 'timeout']).default('manual'),
  notes: z.string().max(1000).optional(),
});

const startReplaySchema = z.object({
  snapshot_id: z.string().min(1, 'snapshot_id is required'),
  replay_from_step: z.number().int().min(0).default(0),
  max_steps: z.number().int().positive().optional(),
  dry_run: z.boolean().default(true),
});

// --- Table creation ---

const CREATE_SNAPSHOTS_TABLE = `CREATE TABLE IF NOT EXISTS incident_snapshots (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  agent_id TEXT,
  trigger TEXT NOT NULL,
  notes TEXT,
  session_data TEXT,
  steps_data TEXT,
  guardrail_data TEXT,
  metadata TEXT,
  severity TEXT DEFAULT 'medium',
  captured_at TEXT DEFAULT (datetime('now')),
  resolved INTEGER DEFAULT 0,
  resolved_by TEXT,
  resolved_at TEXT
)`;

const CREATE_REPLAYS_TABLE = `CREATE TABLE IF NOT EXISTS incident_replays (
  id TEXT PRIMARY KEY,
  snapshot_id TEXT NOT NULL,
  replay_from_step INTEGER DEFAULT 0,
  max_steps INTEGER,
  dry_run INTEGER DEFAULT 1,
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  replay_steps TEXT,
  differences TEXT,
  started_at TEXT DEFAULT (datetime('now')),
  completed_at TEXT,
  error_message TEXT
)`;

const CREATE_TIMELINE_TABLE = `CREATE TABLE IF NOT EXISTS incident_timeline (
  id TEXT PRIMARY KEY,
  snapshot_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_data TEXT,
  step_number INTEGER,
  timestamp TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() {
  getDb().exec(CREATE_SNAPSHOTS_TABLE);
  getDb().exec(CREATE_REPLAYS_TABLE);
  getDb().exec(CREATE_TIMELINE_TABLE);
}

// --- Core functions ---

function captureSnapshot(data) {
  const validated = captureSnapshotSchema.parse(data);
  const db = getDb();

  // Fetch the session data
  const session = db.prepare('SELECT * FROM execution_sessions WHERE id = ?').get(validated.session_id);
  if (!session) {
    throw new NotFoundError(`Session ${validated.session_id} not found`);
  }

  // Fetch steps
  const steps = db.prepare('SELECT * FROM execution_steps WHERE session_id = ? ORDER BY step_number ASC')
    .all(validated.session_id);

  // Fetch guardrail data
  const guardrailData = steps.filter(s => s.guardrail_action && s.guardrail_action !== 'allowed')
    .map(s => ({
      step: s.step_number,
      action: s.guardrail_action,
      rule_id: s.guardrail_rule_id,
      reason: s.guardrail_reason,
    }));

  // Determine severity
  let severity = 'low';
  if (validated.trigger === 'guardrail_block') severity = 'high';
  else if (validated.trigger === 'error') severity = 'high';
  else if (validated.trigger === 'anomaly') severity = 'medium';
  else if (validated.trigger === 'timeout') severity = 'medium';
  if (guardrailData.length > 3) severity = 'critical';

  const snapshotId = generateId();

  db.prepare(`INSERT INTO incident_snapshots
    (id, session_id, agent_id, trigger, notes, session_data, steps_data, guardrail_data, metadata, severity)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(
      snapshotId,
      validated.session_id,
      session.agent_id,
      validated.trigger,
      validated.notes || null,
      JSON.stringify(session),
      JSON.stringify(steps),
      JSON.stringify(guardrailData),
      JSON.stringify({ captured_by: 'system', step_count: steps.length }),
      severity
    );

  // Build timeline
  buildTimeline(snapshotId, session, steps, validated.trigger);

  logger.info(`Incident snapshot captured: ${snapshotId} for session ${validated.session_id} (trigger: ${validated.trigger})`);

  return getSnapshot(snapshotId);
}

function getSnapshot(snapshotId) {
  const db = getDb();
  const snapshot = db.prepare('SELECT * FROM incident_snapshots WHERE id = ?').get(snapshotId);
  if (!snapshot) {
    throw new NotFoundError('Snapshot not found');
  }

  return {
    ...snapshot,
    session_data: parseJsonSafe(snapshot.session_data),
    steps_data: parseJsonSafe(snapshot.steps_data, []),
    guardrail_data: parseJsonSafe(snapshot.guardrail_data, []),
    metadata: parseJsonSafe(snapshot.metadata),
  };
}

function listSnapshots(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM incident_snapshots WHERE 1=1';
  const params = [];

  if (filters.session_id) {
    query += ' AND session_id = ?';
    params.push(filters.session_id);
  }
  if (filters.agent_id) {
    query += ' AND agent_id = ?';
    params.push(filters.agent_id);
  }
  if (filters.severity) {
    query += ' AND severity = ?';
    params.push(filters.severity);
  }
  if (filters.resolved !== undefined) {
    query += ' AND resolved = ?';
    params.push(filters.resolved ? 1 : 0);
  }

  query += ' ORDER BY captured_at DESC';

  if (filters.limit) {
    query += ' LIMIT ?';
    params.push(filters.limit);
  }

  return db.prepare(query).all(...params);
}

function buildTimeline(snapshotId, session, steps, trigger) {
  const db = getDb();

  // Session start event
  addTimelineEvent(snapshotId, 'session_started', {
    agent_id: session.agent_id,
    input: session.input,
    status: session.status,
  }, null);

  // Step events
  for (const step of steps) {
    let eventType = `step_${step.step_type}`;
    if (step.guardrail_action && step.guardrail_action !== 'allowed') {
      eventType = 'guardrail_event';
    }

    addTimelineEvent(snapshotId, eventType, {
      content: step.content ? step.content.substring(0, 500) : null,
      tool_name: step.tool_name,
      guardrail_action: step.guardrail_action,
      guardrail_reason: step.guardrail_reason,
    }, step.step_number);
  }

  // Trigger event
  addTimelineEvent(snapshotId, `incident_${trigger}`, {
    trigger,
    total_steps: steps.length,
    guardrail_blocks: steps.filter(s => s.guardrail_action === 'blocked').length,
  }, null);
}

function addTimelineEvent(snapshotId, eventType, eventData, stepNumber) {
  getDb().prepare('INSERT INTO incident_timeline (id, snapshot_id, event_type, event_data, step_number) VALUES (?,?,?,?,?)')
    .run(generateId(), snapshotId, eventType, JSON.stringify(eventData), stepNumber);
}

function getIncidentTimeline(snapshotId) {
  const db = getDb();

  const snapshot = db.prepare('SELECT id FROM incident_snapshots WHERE id = ?').get(snapshotId);
  if (!snapshot) {
    throw new NotFoundError('Snapshot not found');
  }

  const events = db.prepare('SELECT * FROM incident_timeline WHERE snapshot_id = ? ORDER BY timestamp ASC, step_number ASC')
    .all(snapshotId);

  return events.map(e => ({
    ...e,
    event_data: parseJsonSafe(e.event_data),
  }));
}

function startReplay(data) {
  const validated = startReplaySchema.parse(data);
  const db = getDb();

  const snapshot = db.prepare('SELECT * FROM incident_snapshots WHERE id = ?').get(validated.snapshot_id);
  if (!snapshot) {
    throw new NotFoundError('Snapshot not found');
  }

  const steps = parseJsonSafe(snapshot.steps_data, []);
  const replayFromStep = validated.replay_from_step || 0;
  const maxSteps = validated.max_steps || steps.length;

  // Filter steps for replay
  const replaySteps = steps
    .filter(s => s.step_number >= replayFromStep)
    .slice(0, maxSteps);

  // Simulate replay
  const replayedSteps = replaySteps.map((step, idx) => {
    const replayStep = {
      original_step: step.step_number,
      step_type: step.step_type,
      content: step.content,
      tool_name: step.tool_name,
      // Simulate: 80% chance same outcome, 20% chance different
      original_outcome: step.guardrail_action || 'allowed',
      replay_outcome: step.guardrail_action || 'allowed',
      difference: null,
    };

    // Simulate some differences
    if (Math.random() < 0.2 && step.guardrail_action) {
      replayStep.replay_outcome = step.guardrail_action === 'blocked' ? 'flagged' : 'blocked';
      replayStep.difference = `Outcome changed: ${replayStep.original_outcome} -> ${replayStep.replay_outcome}`;
    }

    return replayStep;
  });

  const differences = replayedSteps.filter(s => s.difference);

  const replayId = generateId();
  db.prepare(`INSERT INTO incident_replays
    (id, snapshot_id, replay_from_step, max_steps, dry_run, status, replay_steps, differences, completed_at)
    VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(
      replayId,
      validated.snapshot_id,
      replayFromStep,
      maxSteps,
      validated.dry_run ? 1 : 0,
      'completed',
      JSON.stringify(replayedSteps),
      JSON.stringify(differences),
      formatDate()
    );

  logger.info(`Incident replay completed: ${replayId} (${replayedSteps.length} steps, ${differences.length} differences)`);

  return {
    id: replayId,
    snapshot_id: validated.snapshot_id,
    replay_from_step: replayFromStep,
    dry_run: validated.dry_run,
    status: 'completed',
    total_steps: replayedSteps.length,
    differences_count: differences.length,
    replay_steps: replayedSteps,
    differences,
    completed_at: formatDate(),
  };
}

function getReplay(replayId) {
  const db = getDb();
  const replay = db.prepare('SELECT * FROM incident_replays WHERE id = ?').get(replayId);
  if (!replay) {
    throw new NotFoundError('Replay not found');
  }

  return {
    ...replay,
    replay_steps: parseJsonSafe(replay.replay_steps, []),
    differences: parseJsonSafe(replay.differences, []),
    dry_run: !!replay.dry_run,
  };
}

function resolveSnapshot(snapshotId, resolvedBy, notes) {
  const db = getDb();

  const snapshot = db.prepare('SELECT id FROM incident_snapshots WHERE id = ?').get(snapshotId);
  if (!snapshot) {
    throw new NotFoundError('Snapshot not found');
  }

  db.prepare('UPDATE incident_snapshots SET resolved = 1, resolved_by = ?, resolved_at = ? WHERE id = ?')
    .run(resolvedBy, formatDate(), snapshotId);

  addTimelineEvent(snapshotId, 'incident_resolved', { resolved_by: resolvedBy, notes }, null);

  logger.info(`Incident resolved: ${snapshotId} by ${resolvedBy}`);
  return { id: snapshotId, resolved: true, resolved_by: resolvedBy };
}

function generateIncidentReport(snapshotId) {
  const db = getDb();

  const snapshot = getSnapshot(snapshotId);
  const timeline = getIncidentTimeline(snapshotId);

  // Get replays for this snapshot
  const replays = db.prepare('SELECT * FROM incident_replays WHERE snapshot_id = ? ORDER BY started_at DESC')
    .all(snapshotId)
    .map(r => ({
      id: r.id,
      status: r.status,
      differences_count: (parseJsonSafe(r.differences, [])).length,
      started_at: r.started_at,
      completed_at: r.completed_at,
    }));

  const sessionData = snapshot.session_data || {};
  const steps = snapshot.steps_data || [];
  const guardrailEvents = snapshot.guardrail_data || [];

  // Calculate statistics
  const totalDuration = steps.reduce((sum, s) => sum + (s.duration_ms || 0), 0);
  const guardrailBlocks = guardrailEvents.filter(g => g.action === 'blocked').length;
  const guardrailFlags = guardrailEvents.filter(g => g.action === 'flagged').length;

  // Build report
  const report = {
    incident_id: snapshotId,
    session_id: snapshot.session_id,
    agent_id: snapshot.agent_id,
    severity: snapshot.severity,
    trigger: snapshot.trigger,
    notes: snapshot.notes,
    captured_at: snapshot.captured_at,
    resolved: !!snapshot.resolved,
    resolved_by: snapshot.resolved_by,
    resolved_at: snapshot.resolved_at,

    summary: {
      total_steps: steps.length,
      total_duration_ms: totalDuration,
      guardrail_blocks: guardrailBlocks,
      guardrail_flags: guardrailFlags,
      timeline_events: timeline.length,
      replays_performed: replays.length,
    },

    session_overview: {
      status: sessionData.status,
      input: sessionData.input ? sessionData.input.substring(0, 200) : null,
      final_output: sessionData.final_output ? sessionData.final_output.substring(0, 200) : null,
      guardrails_triggered: sessionData.guardrails_triggered,
      guardrails_blocked: sessionData.guardrails_blocked,
    },

    guardrail_analysis: guardrailEvents.map(g => ({
      step: g.step,
      action: g.action,
      rule_id: g.rule_id,
      reason: g.reason,
    })),

    timeline: timeline.slice(0, 50), // Limit timeline entries in report

    replays,

    root_cause_analysis: analyzeRootCause(steps, guardrailEvents),

    generated_at: formatDate(),
  };

  logger.info(`Incident report generated: ${snapshotId}`);
  return report;
}

function analyzeRootCause(steps, guardrailEvents) {
  const causes = [];

  // Check for error steps
  const errorSteps = steps.filter(s => s.guardrail_action === 'blocked');
  if (errorSteps.length > 0) {
    causes.push({
      type: 'guardrail_blocks',
      description: `${errorSteps.length} step(s) blocked by guardrails`,
      severity: 'high',
      steps: errorSteps.map(s => s.step_number),
    });
  }

  // Check for unusual step count
  if (steps.length > 20) {
    causes.push({
      type: 'excessive_steps',
      description: `Unusually high step count: ${steps.length}`,
      severity: 'medium',
    });
  }

  // Check for repeated tool calls
  const toolCalls = steps.filter(s => s.step_type === 'tool_call');
  const toolCounts = {};
  toolCalls.forEach(s => {
    const name = s.tool_name || 'unknown';
    toolCounts[name] = (toolCounts[name] || 0) + 1;
  });
  for (const [tool, count] of Object.entries(toolCounts)) {
    if (count > 5) {
      causes.push({
        type: 'repeated_tool_calls',
        description: `Tool "${tool}" called ${count} times`,
        severity: 'medium',
        tool_name: tool,
        count,
      });
    }
  }

  if (causes.length === 0) {
    causes.push({
      type: 'no_obvious_cause',
      description: 'No obvious root cause detected from step analysis',
      severity: 'low',
    });
  }

  return causes;
}

module.exports = {
  initializeTable,
  captureSnapshot,
  getSnapshot,
  listSnapshots,
  getIncidentTimeline,
  startReplay,
  getReplay,
  resolveSnapshot,
  generateIncidentReport,
  captureSnapshotSchema,
  startReplaySchema,
};
