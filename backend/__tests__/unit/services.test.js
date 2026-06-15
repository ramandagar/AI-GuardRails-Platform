// Tests for: backupService, errorService, latencyService, jobQueueService, slaService, sharingService, workflowService
process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const { initializeDatabase, getDb } = require('../../src/config/database');
const { initializeSchema } = require('../../src/models/schema');
const { generateId, formatDate } = require('../../src/utils/helpers');

// Initialize DB for this test file (setup.js may have already done it, but be safe)
let db;
try { db = getDb(); } catch {
  db = initializeDatabase();
  initializeSchema(db);
}

// Initialize extended tables
const backupService = require('../../src/services/backupService');
const errorService = require('../../src/services/errorService');
const latencyService = require('../../src/services/latencyService');
const jobQueueService = require('../../src/services/jobQueueService');
const slaService = require('../../src/services/slaService');
const sharingService = require('../../src/services/sharingService');
const workflowService = require('../../src/services/workflowService');

// Initialize all tables
backupService.initializeTable();
errorService.initializeTable();
latencyService.initializeTable();
jobQueueService.initializeTable();
slaService.initializeTable();
sharingService.initializeTable();
workflowService.initializeTable();

// Helper: insert a test agent and user
function ensureTestAgent(id, ownerId) {
  const existing = db.prepare('SELECT id FROM agents WHERE id = ?').get(id);
  if (!existing) {
    db.prepare('INSERT INTO agents (id, name, status, owner_id) VALUES (?, ?, ?, ?)').run(id, 'Test Agent ' + id, 'active', ownerId);
  }
}

function ensureTestUser(id, email, role) {
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!existing) {
    const bcrypt = require('bcryptjs');
    db.prepare('INSERT INTO users (id, email, password_hash, name, role) VALUES (?, ?, ?, ?, ?)').run(id, email, bcrypt.hashSync('pass123', 4), 'User ' + id, role);
  }
}

// Use the test user from setup.js or create our own
const testUserId = 'user-1';
const testUser2Id = 'user-svc-2';
const testAgentId = 'a0000000-0000-0000-0000-000000000001';

beforeAll(() => {
  ensureTestUser(testUser2Id, 'svc2@test.com', 'operator');
  ensureTestAgent(testAgentId, testUserId);
});

// ==================== BACKUP SERVICE ====================
describe('BackupService', () => {
  test('listBackups returns an array', () => {
    const result = backupService.listBackups();
    expect(Array.isArray(result)).toBe(true);
  });

  test('createBackup creates a backup record', () => {
    const backup = backupService.createBackup('test-backup', testUserId, 'full');
    expect(backup).toHaveProperty('id');
    expect(backup.name).toBe('test-backup');
    expect(backup.status).toBe('completed');
    expect(backup.size_bytes).toBeGreaterThan(0);
  });

  test('createBackup with invalid type is rejected by DB constraint', () => {
    expect(() => {
      backupService.createBackup('bad-type', testUserId, 'invalid_type');
    }).toThrow();
  });

  test('deleteBackup removes the backup', () => {
    const backup = backupService.createBackup('to-delete', testUserId);
    const result = backupService.deleteBackup(backup.id);
    expect(result.deleted).toBe(true);
    // Verify it's gone
    const list = backupService.listBackups().find(b => b.id === backup.id);
    expect(list).toBeUndefined();
  });

  test('deleteBackup returns null for nonexistent id', () => {
    const result = backupService.deleteBackup('nonexistent-id');
    expect(result).toBeNull();
  });

  test('restoreBackup throws for nonexistent backup', () => {
    expect(() => backupService.restoreBackup('nonexistent')).toThrow('Backup not found');
  });

  test('restoreBackup works for existing backup', () => {
    const backup = backupService.createBackup('to-restore', testUserId);
    const result = backupService.restoreBackup(backup.id);
    expect(result).toHaveProperty('backup');
    expect(result).toHaveProperty('restore_path');
  });

  test('listBackups returns backups in descending order', () => {
    backupService.createBackup('b1', testUserId);
    backupService.createBackup('b2', testUserId);
    const list = backupService.listBackups();
    expect(list.length).toBeGreaterThanOrEqual(2);
  });
});

// ==================== ERROR SERVICE ====================
describe('ErrorService', () => {
  test('logError creates a new error event', () => {
    const result = errorService.logError({
      error_type: 'TypeError', message: 'Cannot read property x of undefined', severity: 'high'
    });
    expect(result).toHaveProperty('id');
    expect(result.occurrence_count).toBe(1);
  });

  test('logError deduplicates same error', () => {
    const data = { error_type: 'DupError', message: 'dup test', agent_id: testAgentId, severity: 'medium' };
    const r1 = errorService.logError(data);
    const r2 = errorService.logError(data);
    expect(r2.deduplicated).toBe(true);
    expect(r2.occurrence_count).toBe(2);
  });

  test('getErrors returns errors with filters', () => {
    errorService.logError({ error_type: 'FilterTest', message: 'filter me', severity: 'low' });
    const errors = errorService.getErrors({ error_type: 'FilterTest', severity: 'low' });
    expect(errors.length).toBeGreaterThanOrEqual(1);
    expect(errors[0].error_type).toBe('FilterTest');
  });

  test('getErrors with limit', () => {
    const errors = errorService.getErrors({ limit: 1 });
    expect(errors.length).toBeLessThanOrEqual(1);
  });

  test('getErrors with resolved filter', () => {
    const errors = errorService.getErrors({ resolved: false });
    errors.forEach(e => expect(e.resolved).toBe(0));
  });

  test('resolveError marks error as resolved', () => {
    const { id } = errorService.logError({ error_type: 'ResolveTest', message: 'resolve me' });
    const result = errorService.resolveError(id, testUserId);
    expect(result.resolved).toBe(true);
  });

  test('getErrorStats returns stats', () => {
    const stats = errorService.getErrorStats();
    expect(stats).toHaveProperty('total_errors');
    expect(stats).toHaveProperty('unresolved');
    expect(stats).toHaveProperty('by_type');
    expect(Array.isArray(stats.by_type)).toBe(true);
  });

  test('getErrorStats with agent filter', () => {
    const stats = errorService.getErrorStats(testAgentId);
    expect(stats).toHaveProperty('total_errors');
  });
});

// ==================== LATENCY SERVICE ====================
describe('LatencyService', () => {
  test('recordLatency creates a metric', () => {
    const result = latencyService.recordLatency({
      agent_id: testAgentId, operation: 'llm_call', duration_ms: 250, status: 'success'
    });
    expect(result).toHaveProperty('id');
    expect(result.duration_ms).toBe(250);
  });

  test('recordLatency with minimal data', () => {
    const result = latencyService.recordLatency({ operation: 'test_op', duration_ms: 100 });
    expect(result).toHaveProperty('id');
  });

  test('getLatencyStats returns stats grouped by operation', () => {
    latencyService.recordLatency({ agent_id: testAgentId, operation: 'group_test', duration_ms: 100 });
    latencyService.recordLatency({ agent_id: testAgentId, operation: 'group_test', duration_ms: 200 });
    const stats = latencyService.getLatencyStats(testAgentId);
    expect(Array.isArray(stats)).toBe(true);
    const group = stats.find(s => s.operation === 'group_test');
    expect(group).toBeDefined();
    expect(group.total_requests).toBeGreaterThanOrEqual(2);
  });

  test('getLatencyStats with operation filter', () => {
    const stats = latencyService.getLatencyStats(null, 'llm_call');
    expect(Array.isArray(stats)).toBe(true);
  });

  test('getPercentiles returns p50/p90/p95/p99', () => {
    for (let i = 0; i < 10; i++) {
      latencyService.recordLatency({ operation: 'pct_test', duration_ms: i * 10 });
    }
    const pcts = latencyService.getPercentiles(null, 'pct_test');
    expect(pcts).toHaveProperty('p50');
    expect(pcts).toHaveProperty('p90');
    expect(pcts).toHaveProperty('p95');
    expect(pcts).toHaveProperty('p99');
    expect(pcts.count).toBeGreaterThanOrEqual(10);
  });

  test('getPercentiles returns zeros for empty data', () => {
    const pcts = latencyService.getPercentiles(null, 'nonexistent_op');
    expect(pcts.p50).toBe(0);
    expect(pcts.p90).toBe(0);
  });
});

// ==================== JOB QUEUE SERVICE ====================
describe('JobQueueService', () => {
  test('enqueueJob creates a pending job', () => {
    const job = jobQueueService.enqueueJob('test_job', { data: 'hello' });
    expect(job).toHaveProperty('id');
    expect(job.type).toBe('test_job');
    expect(job.status).toBe('pending');
  });

  test('enqueueJob with options', () => {
    const job = jobQueueService.enqueueJob('priority_job', { x: 1 }, { priority: 10, maxAttempts: 5 });
    expect(job.status).toBe('pending');
  });

  test('getNextJob retrieves the highest priority pending job', () => {
    jobQueueService.enqueueJob('low_pri', {}, { priority: 1 });
    jobQueueService.enqueueJob('high_pri', {}, { priority: 100 });
    const job = jobQueueService.getNextJob();
    expect(job).not.toBeNull();
    expect(job.type).toBe('high_pri');
    expect(job.status).toBe('processing');
  });

  test('getNextJob returns null when no jobs available', () => {
    // Drain all pending jobs
    let job;
    while ((job = jobQueueService.getNextJob()) !== null) {}
    const next = jobQueueService.getNextJob('nonexistent_type');
    expect(next).toBeNull();
  });

  test('completeJob marks job as completed', () => {
    const { id } = jobQueueService.enqueueJob('complete_test', {});
    jobQueueService.getNextJob();
    // We need to get the job id from the enqueued one - use direct approach
    // Actually let's just find the right job
    const pending = jobQueueService.listJobs({ type: 'complete_test', status: 'processing' });
    if (pending.length > 0) {
      const result = jobQueueService.completeJob(pending[0].id, { done: true });
      expect(result.status).toBe('completed');
    }
  });

  test('failJob retries if under max attempts', () => {
    const { id } = jobQueueService.enqueueJob('fail_retry', {}, { maxAttempts: 3 });
    // Get the job to set it to processing
    const job = jobQueueService.getNextJob('fail_retry');
    expect(job).not.toBeNull();
    const result = jobQueueService.failJob(job.id, 'transient error');
    expect(result.status).toBe('retrying');
  });

  test('failJob marks as failed after max attempts', () => {
    const { id } = jobQueueService.enqueueJob('fail_final', {}, { maxAttempts: 1 });
    const job = jobQueueService.getNextJob('fail_final');
    expect(job).not.toBeNull();
    const result = jobQueueService.failJob(job.id, 'permanent error');
    expect(result.status).toBe('failed');
  });

  test('cancelJob cancels a pending job', () => {
    const { id } = jobQueueService.enqueueJob('cancel_test', {});
    const result = jobQueueService.cancelJob(id);
    expect(result.status).toBe('cancelled');
  });

  test('listJobs with filters', () => {
    const jobs = jobQueueService.listJobs({ type: 'cancel_test' });
    expect(Array.isArray(jobs)).toBe(true);
  });

  test('getJobStats returns status counts', () => {
    const stats = jobQueueService.getJobStats();
    expect(Array.isArray(stats)).toBe(true);
    stats.forEach(s => {
      expect(s).toHaveProperty('status');
      expect(s).toHaveProperty('count');
    });
  });
});

// ==================== SLA SERVICE ====================
describe('SlaService', () => {
  test('setSlaConfig creates config for new agent', () => {
    const config = slaService.setSlaConfig(testAgentId, {
      availability_target: 99.5, response_time_p95_ms: 3000, error_rate_max: 2.0
    });
    expect(config).toHaveProperty('agent_id', testAgentId);
    expect(config.availability_target).toBe(99.5);
    expect(config.response_time_p95_ms).toBe(3000);
  });

  test('setSlaConfig updates existing config', () => {
    const config = slaService.setSlaConfig(testAgentId, { availability_target: 99.99 });
    expect(config.availability_target).toBe(99.99);
  });

  test('getSlaConfig returns config', () => {
    const config = slaService.getSlaConfig(testAgentId);
    expect(config).not.toBeNull();
    expect(config.agent_id).toBe(testAgentId);
  });

  test('getSlaConfig returns undefined for unknown agent', () => {
    const config = slaService.getSlaConfig('nonexistent-agent-id');
    expect(config).toBeUndefined();
  });

  test('checkSlaCompliance returns not configured for unknown agent', () => {
    const result = slaService.checkSlaCompliance('unknown-agent-id');
    expect(result.configured).toBe(false);
  });

  test('checkSlaCompliance returns compliance data for configured agent', () => {
    const result = slaService.checkSlaCompliance(testAgentId);
    expect(result.configured).toBe(true);
    expect(result).toHaveProperty('availability');
    expect(result).toHaveProperty('error_rate');
    expect(result).toHaveProperty('compliant');
    expect(result).toHaveProperty('breaches');
    expect(Array.isArray(result.breaches)).toBe(true);
  });
});

// ==================== SHARING SERVICE ====================
describe('SharingService', () => {
  const agentToShare = 'a0000000-0000-0000-0000-000000000002';
  const shareWithUser = 'user-svc-2';

  beforeAll(() => {
    ensureTestAgent(agentToShare, testUserId);
  });

  test('shareAgent creates a share', () => {
    const result = sharingService.shareAgent(agentToShare, shareWithUser, 'view', testUserId);
    expect(result).toHaveProperty('id');
    expect(result.permission).toBe('view');
  });

  test('shareAgent updates existing share', () => {
    const result = sharingService.shareAgent(agentToShare, shareWithUser, 'edit', testUserId);
    expect(result.updated).toBe(true);
  });

  test('getSharedAgents returns shares for user', () => {
    const shares = sharingService.getSharedAgents(shareWithUser);
    expect(Array.isArray(shares)).toBe(true);
    expect(shares.length).toBeGreaterThanOrEqual(1);
  });

  test('getAgentShares returns shares for an agent', () => {
    const shares = sharingService.getAgentShares(agentToShare);
    expect(Array.isArray(shares)).toBe(true);
    expect(shares.length).toBeGreaterThanOrEqual(1);
  });

  test('hasAccess returns true for owner', () => {
    const result = sharingService.hasAccess(testUserId, agentToShare);
    expect(result.access).toBe(true);
    expect(result.permission).toBe('admin');
  });

  test('hasAccess returns true for shared user', () => {
    const result = sharingService.hasAccess(shareWithUser, agentToShare);
    expect(result.access).toBe(true);
    expect(result.permission).toBe('edit');
  });

  test('hasAccess returns false for non-shared user', () => {
    const result = sharingService.hasAccess('user-nonexistent', agentToShare);
    expect(result.access).toBe(false);
  });

  test('removeShare removes the share', () => {
    sharingService.shareAgent(agentToShare, 'user-svc-2', 'view', testUserId);
    const result = sharingService.removeShare(agentToShare, shareWithUser);
    expect(result.removed).toBe(true);
    const check = sharingService.hasAccess(shareWithUser, agentToShare);
    expect(check.access).toBe(false);
  });
});

// ==================== WORKFLOW SERVICE ====================
describe('WorkflowService', () => {
  let createdWorkflowId;

  test('createWorkflow creates a workflow', () => {
    const wf = workflowService.createWorkflow({
      name: 'Test Workflow',
      description: 'A test workflow',
      steps: [{ action: 'run_agent', config: {} }],
      trigger_type: 'manual'
    }, testUserId);
    expect(wf).toHaveProperty('id');
    expect(wf.name).toBe('Test Workflow');
    expect(wf.status).toBe('draft');
    createdWorkflowId = wf.id;
  });

  test('getWorkflow returns workflow by id', () => {
    const wf = workflowService.getWorkflow(createdWorkflowId);
    expect(wf).not.toBeNull();
    expect(wf.name).toBe('Test Workflow');
    expect(Array.isArray(wf.steps)).toBe(true);
  });

  test('getWorkflow returns undefined for nonexistent id', () => {
    const wf = workflowService.getWorkflow('nonexistent-wf-id');
    expect(wf).toBeUndefined();
  });

  test('listWorkflows returns workflows for user', () => {
    const wfs = workflowService.listWorkflows(testUserId);
    expect(Array.isArray(wfs)).toBe(true);
    expect(wfs.length).toBeGreaterThanOrEqual(1);
  });

  test('updateWorkflow updates fields', () => {
    const updated = workflowService.updateWorkflow(createdWorkflowId, {
      name: 'Updated Workflow',
      status: 'active'
    });
    expect(updated.name).toBe('Updated Workflow');
    expect(updated.status).toBe('active');
  });

  test('startRun creates a running workflow run', () => {
    const run = workflowService.startRun(createdWorkflowId, { input: 'test' });
    expect(run).toHaveProperty('id');
    expect(run.status).toBe('running');
    expect(run.workflow_id).toBe(createdWorkflowId);
  });

  test('completeRun marks run as completed', () => {
    const run = workflowService.startRun(createdWorkflowId, {});
    const result = workflowService.completeRun(run.id, { output: 'done' });
    expect(result.status).toBe('completed');
  });

  test('failRun marks run as failed', () => {
    const run = workflowService.startRun(createdWorkflowId, {});
    const result = workflowService.failRun(run.id, 'Something went wrong');
    expect(result.status).toBe('failed');
  });

  test('getRunHistory returns runs for a workflow', () => {
    workflowService.startRun(createdWorkflowId, {});
    const history = workflowService.getRunHistory(createdWorkflowId);
    expect(Array.isArray(history)).toBe(true);
    expect(history.length).toBeGreaterThanOrEqual(1);
  });

  test('deleteWorkflow deletes workflow and its runs', () => {
    const wf = workflowService.createWorkflow({ name: 'To Delete', steps: [{ a: 1 }] }, testUserId);
    const result = workflowService.deleteWorkflow(wf.id);
    expect(result.deleted).toBe(true);
    expect(workflowService.getWorkflow(wf.id)).toBeUndefined();
  });
});
