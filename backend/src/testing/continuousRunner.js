const logger = require('../utils/logger');
const jobs = new Map();

class ContinuousTestRunner {
  schedule(suiteId, intervalMinutes, runFn) {
    const id = `suite-${suiteId}`;
    if (jobs.has(id)) this.cancel(suiteId);
    const timer = setInterval(async () => {
      try { logger.info(`Running continuous test suite: ${suiteId}`); await runFn(suiteId); }
      catch (e) { logger.error(`Continuous test error for ${suiteId}: ${e.message}`); }
    }, intervalMinutes * 60000);
    jobs.set(id, { timer, intervalMinutes, startedAt: new Date().toISOString() });
    logger.info(`Scheduled continuous tests for suite ${suiteId} every ${intervalMinutes} minutes`);
    return { suiteId, intervalMinutes, status: 'scheduled' };
  }

  cancel(suiteId) {
    const id = `suite-${suiteId}`;
    const job = jobs.get(id);
    if (job) { clearInterval(job.timer); jobs.delete(id); logger.info(`Cancelled continuous tests for ${suiteId}`); }
  }

  getScheduledJobs() { return Array.from(jobs.entries()).map(([id, job]) => ({ id, ...job, timer: undefined })); }
}

module.exports = { ContinuousTestRunner };
