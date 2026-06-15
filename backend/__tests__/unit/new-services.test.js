process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'error';

const { initializeDatabase } = require('../../src/config/database');
const { initializeSchema, initializeExtendedTables } = require('../../src/models/schema');

let db;

beforeAll(() => {
  db = initializeDatabase();
  initializeSchema(db);
  initializeExtendedTables(db);
});

afterAll(() => {
  if (db) db.close();
});

describe('BackupService', () => {
  const backupService = require('../../src/services/backupService');

  test('listBackups returns array', () => {
    const result = backupService.listBackups();
    expect(Array.isArray(result)).toBe(true);
  });
});

describe('ErrorService', () => {
  const errorService = require('../../src/services/errorService');

  test('logError creates error entry', () => {
    const result = errorService.logError({
      error_type: 'TestError',
      message: 'Test error message',
      severity: 'medium',
    });
    expect(result.id).toBeDefined();
    expect(result.occurrence_count).toBe(1);
  });

  test('logError deduplicates same error', () => {
    errorService.logError({ error_type: 'DupError', message: 'Dup test' });
    const result = errorService.logError({ error_type: 'DupError', message: 'Dup test' });
    expect(result.deduplicated).toBe(true);
    expect(result.occurrence_count).toBe(2);
  });

  test('getErrors returns list', () => {
    const errors = errorService.getErrors();
    expect(errors.length).toBeGreaterThan(0);
  });

  test('getErrors filters by severity', () => {
    const errors = errorService.getErrors({ severity: 'medium' });
    errors.forEach(e => expect(e.severity).toBe('medium'));
  });

  test('getErrorStats returns stats', () => {
    const stats = errorService.getErrorStats();
    expect(stats.total_errors).toBeDefined();
    expect(stats.by_type).toBeDefined();
  });

  test('resolveError marks as resolved', () => {
    const errors = errorService.getErrors({ resolved: false });
    if (errors.length > 0) {
      const result = errorService.resolveError(errors[0].id, 'test-user');
      expect(result.resolved).toBe(true);
    }
  });
});

describe('LatencyService', () => {
  const latencyService = require('../../src/services/latencyService');

  test('recordLatency creates entry', () => {
    const result = latencyService.recordLatency({
      operation: 'test_op',
      duration_ms: 150,
      agent_id: 'test-agent',
    });
    expect(result.id).toBeDefined();
    expect(result.duration_ms).toBe(150);
  });

  test('getLatencyStats returns stats', () => {
    latencyService.recordLatency({ operation: 'api_call', duration_ms: 200 });
    latencyService.recordLatency({ operation: 'api_call', duration_ms: 300 });
    const stats = latencyService.getLatencyStats(null, 'api_call');
    expect(stats.length).toBeGreaterThan(0);
    expect(stats[0].avg_ms).toBeDefined();
  });

  test('getPercentiles returns percentiles', () => {
    for (let i = 0; i < 10; i++) {
      latencyService.recordLatency({ operation: 'pct_test', duration_ms: i * 100 });
    }
    const pct = latencyService.getPercentiles(null, 'pct_test');
    expect(pct.p50).toBeDefined();
    expect(pct.p90).toBeDefined();
    expect(pct.p95).toBeDefined();
  });
});

describe('JobQueueService', () => {
  const jobQueueService = require('../../src/services/jobQueueService');

  test('enqueueJob creates job', () => {
    const result = jobQueueService.enqueueJob('test_type', { key: 'value' });
    expect(result.id).toBeDefined();
    expect(result.type).toBe('test_type');
    expect(result.status).toBe('pending');
  });

  test('listJobs returns jobs', () => {
    const jobs = jobQueueService.listJobs();
    expect(jobs.length).toBeGreaterThan(0);
  });

  test('getNextJob returns pending job', () => {
    jobQueueService.enqueueJob('nextjob_test', { key: 'value' });
    const job = jobQueueService.getNextJob('nextjob_test');
   expect(job).toBeDefined();
   expect(job.status).toBe('processing');
 });

  test('completeJob marks as completed', () => {
    const job = jobQueueService.enqueueJob('complete_test', {});
    const next = jobQueueService.getNextJob('complete_test');
    if (next) {
      const result = jobQueueService.completeJob(next.id, { output: 'done' });
      expect(result.status).toBe('completed');
    }
  });

  test('getJobStats returns stats', () => {
    const stats = jobQueueService.getJobStats();
    expect(Array.isArray(stats)).toBe(true);
  });

  test('cancelJob cancels pending job', () => {
    const job = jobQueueService.enqueueJob('cancel_test', {});
    const result = jobQueueService.cancelJob(job.id);
    expect(result.status).toBe('cancelled');
  });
});

describe('SlaService', () => {
  const slaService = require('../../src/services/slaService');

  test('setSlaConfig creates config', () => {
    const result = slaService.setSlaConfig('test-agent-id', {
      availability_target: 99.5,
      response_time_p95_ms: 3000,
    });
    expect(result).toBeDefined();
    expect(result.availability_target).toBe(99.5);
  });

  test('getSlaConfig returns config', () => {
    const config = slaService.getSlaConfig('test-agent-id');
    expect(config).toBeDefined();
    expect(config.availability_target).toBe(99.5);
  });

  test('checkSlaCompliance returns compliance', () => {
    const compliance = slaService.checkSlaCompliance('test-agent-id');
    expect(compliance.configured).toBe(true);
    expect(compliance.compliant).toBeDefined();
  });
});

describe('SharingService', () => {
  const sharingService = require('../../src/services/sharingService');

  test('getSharedAgents returns array', () => {
    const shares = sharingService.getSharedAgents('test-user');
    expect(Array.isArray(shares)).toBe(true);
  });
});

describe('WorkflowService', () => {
  const workflowService = require('../../src/services/workflowService');

  test('createWorkflow creates workflow', () => {
    const result = workflowService.createWorkflow({
      name: 'Test WF',
      steps: [{ id: 's1', type: 'llm_call' }],
    }, 'test-user');
    expect(result.id).toBeDefined();
    expect(result.name).toBe('Test WF');
  });

  test('listWorkflows returns workflows', () => {
    const workflows = workflowService.listWorkflows('test-user');
    expect(workflows.length).toBeGreaterThan(0);
  });

  test('getWorkflow returns workflow', () => {
    const workflows = workflowService.listWorkflows('test-user');
    if (workflows.length > 0) {
      const wf = workflowService.getWorkflow(workflows[0].id);
      expect(wf).toBeDefined();
      expect(wf.steps).toBeDefined();
    }
  });

  test('deleteWorkflow deletes', () => {
    const wf = workflowService.createWorkflow({ name: 'Del Test', steps: [{ id: 's1' }] }, 'test-user');
    const result = workflowService.deleteWorkflow(wf.id);
    expect(result.deleted).toBe(true);
  });
});
