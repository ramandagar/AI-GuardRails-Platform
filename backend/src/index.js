require('dotenv').config();
const { initSentry, captureError } = require('./config/sentry');
// Load production env if NODE_ENV=production
if (process.env.NODE_ENV === 'production') {
  require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.production'), override: false });
}
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const logger = require('./utils/logger');
// Initialize Sentry before other middleware
// (initSentry will skip if SENTRY_DSN is not set)
const { initializeDatabase, closeDb, getDbType } = require('./config/databaseAdapter');
const { initializeSchema } = require('./models/schema');
const { seedDatabase } = require('./config/seed');
const errorHandler = require('./middleware/errorHandler');
const securityMiddleware = require('./middleware/security');
const { initializeRedis, closeRedis } = require('./config/redis');

const authRoutes = require('./routes/auth');
const agentRoutes = require('./routes/agents');
const guardrailRoutes = require('./routes/guardrails');
const executionRoutes = require('./routes/executions');
const testRoutes = require('./routes/tests');
const trustRoutes = require('./routes/trust');
const paymentRoutes = require('./routes/payments');

// New feature routes
const templateRoutes = require('./routes/templates');
const webhookRoutes = require('./routes/webhooks');
const teamRoutes = require('./routes/teams');
const commentRoutes = require('./routes/comments');
const notificationRoutes = require('./routes/notifications');
const deploymentRoutes = require('./routes/deployments');
const { featureFlagRouter } = deploymentRoutes;
const securityRoutes = require('./routes/security');
// Additional feature routes
const backupRoutes = require('./routes/backups');
const errorRoutes = require('./routes/errors');
const latencyRoutes = require('./routes/latency');
const jobRoutes = require('./routes/jobs');
const slaRoutes = require('./routes/sla');
const sharingRoutes = require('./routes/sharing');
const workflowRoutes = require('./routes/workflows');
const checkRoutes = require('./routes/check');
// Monitoring, prompt injection, and PII routes
const monitoringRoutes = require('./routes/monitoring');
const promptInjectionRoutes = require('./routes/promptInjection');
const piiRoutes = require('./routes/pii');
// Guardrail v2 services routes
const memoryPoisonRoutes = require('./routes/memory');
const agentIdentityRoutes = require('./routes/agentIdentity');
const actionTerminationRoutes = require('./routes/actions');
const modelGateRoutes = require('./routes/modelGate');
const incidentReplayRoutes = require('./routes/incidents');
const trustGraphRoutes = require('./routes/trustGraph');
// AI-native features routes
const purposeBindingRoutes = require('./routes/purposeBinding');
const indirectInjectionRoutes = require('./routes/indirectInjection');
const cascadeRoutes = require('./routes/cascade');
const modelConsistencyRoutes = require('./routes/modelConsistency');
const escalationRoutes = require('./routes/escalation');
// Services
const { monitoringService } = require('./services/monitoringService');
const { setupWebSocket } = require('./services/websocketService');
// Billing routes
const billingRoutes = require('./routes/billing');

async function createApp() {
  const app = express();

  // Initialize Sentry error monitoring
  initSentry(app);

  // Sentry request handler (must be first middleware)
  // Note: Sentry handlers skipped — Sentry is optional and only activated with valid DSN

  // Initialize database (async for PostgreSQL, sync for SQLite)
  const db = await initializeDatabase();
  const dbType = getDbType();
  logger.info(`Database type: ${dbType}`);

  // Only run schema initialization for SQLite
  // PostgreSQL uses the migration script
  if (dbType === 'sqlite') {
    initializeSchema(db);
  } else {
    logger.info('PostgreSQL mode: skipping in-app schema init (use migration script)');
  }

  // Initialize extended tables
  try {
    const { initializeExtendedTables } = require('./models/schema');
    if (dbType === 'sqlite') {
      initializeExtendedTables(db);
    }
  } catch (e) {
    logger.warn('Extended tables init skipped:', e.message);
  }

  // Seed templates
  try {
    const { seedTemplates } = require('./services/templateService');
    seedTemplates();
  } catch (e) {}

  await seedDatabase();

  // Initialize Redis (for rate limiting and caching)
  try {
    await initializeRedis();
  } catch (e) {
    logger.warn('Redis initialization failed, using in-memory rate limiting:', e.message);
  }

  // Compression middleware (gzip responses)
  app.use(compression({
    level: 6,
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers['x-no-compression']) return false;
      return compression.filter(req, res);
    },
  }));

  // Security middleware
  app.use(securityMiddleware.requestIdMiddleware);
  app.use(securityMiddleware.securityHeaders);
  app.use(helmet(securityMiddleware.getHelmetConfig()));
  app.use(cors(securityMiddleware.getCorsConfig()));

  // Trust proxy for accurate IP behind reverse proxy
  if (config.nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }

  // Rate limiting
  const limiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMax,
    message: { error: 'Too many requests, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use(limiter);

  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Request logging (skip health checks in production)
  app.use((req, res, next) => {
    if (config.nodeEnv === 'production' && req.url === '/api/health') {
      return next();
    }
    logger.info(`${req.method} ${req.url}`, {
      method: req.method,
      url: req.url,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    next();
  });

  // Monitoring middleware: track request timing
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      if (req.url.startsWith('/api/')) {
        monitoringService.publishEvent('execution_step', {
          method: req.method,
          path: req.url,
          statusCode: res.statusCode,
          durationMs: duration,
        });
      }
    });
    next();
  });

  // Per-IP rate limiting for auth endpoints (brute force protection)
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // 20 attempts per window
    message: { error: 'Too many login attempts, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.ip,
  });
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);

  // Stricter rate limit for sensitive endpoints
  const sensitiveLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 50,
    message: { error: 'Too many requests to sensitive endpoint.' },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/billing', sensitiveLimiter);
  app.use('/api/export', sensitiveLimiter);
  app.use('/api/security/api-keys', sensitiveLimiter);
  app.use('/api/auth/change-password', sensitiveLimiter);

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), environment: config.nodeEnv });
  });

  // API routes - Auth routes are public
  app.use('/api/auth', authRoutes);

  // Billing plans are public (no auth required)
  app.get('/api/billing/plans', (req, res, next) => {
    try {
      const stripeService = require('./services/stripeService');
      res.json({ success: true, data: stripeService.getPlans(), mock: stripeService.isMockMode() });
    } catch (e) { next(e); }
  });

  // All other API routes require authentication
  const { jwtAuth } = require('./middleware/auth');
  const { requireRole } = require('./middleware/auth');
  app.use('/api', jwtAuth);

  // Protected route modules
  app.use('/api/agents', agentRoutes);
  app.use('/api/guardrails', guardrailRoutes);
  app.use('/api/executions', executionRoutes);
  app.use('/api/tests', testRoutes);
  app.use('/api/trust', trustRoutes);
  app.use('/api/payments', paymentRoutes);

  // New feature routes
  app.use('/api/templates', templateRoutes);
  app.use('/api/webhooks', webhookRoutes);
  app.use('/api/teams', teamRoutes);
  app.use('/api/comments', commentRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/deployments', deploymentRoutes);
  app.use('/api/feature-flags', featureFlagRouter);
  app.use('/api/security', securityRoutes);
  // New feature routes
  app.use('/api/backups', backupRoutes);
  app.use('/api/errors', errorRoutes);
  app.use('/api/latency', latencyRoutes);
  app.use('/api/jobs', jobRoutes);
  app.use('/api/sla', slaRoutes);
  app.use('/api/sharing', sharingRoutes);
  app.use('/api/workflows', workflowRoutes);
  app.use('/api/check', checkRoutes);
  // Monitoring, prompt injection, and PII routes
  app.use('/api/monitoring', monitoringRoutes);
  app.use('/api/prompt-injection', promptInjectionRoutes);
  app.use('/api/pii', piiRoutes);
  // Guardrail v2 service routes
  app.use('/api/memory', memoryPoisonRoutes);
  app.use('/api/agent-identity', agentIdentityRoutes);
  app.use('/api/actions', actionTerminationRoutes);
  app.use('/api/model-gate', modelGateRoutes);
  app.use('/api/incidents', incidentReplayRoutes);
  app.use('/api/trust-graph', trustGraphRoutes);
  app.use('/api/billing', billingRoutes);
  // AI-native feature routes
  app.use('/api/purpose-binding', purposeBindingRoutes);
  app.use('/api/indirect-injection', indirectInjectionRoutes);
  app.use('/api/cascade', cascadeRoutes);
  app.use('/api/model-consistency', modelConsistencyRoutes);
  app.use('/api/escalation', escalationRoutes);

  // Direct API endpoints for features without route files
  // All inline endpoints wrapped with try/catch for error safety

  // LLM
  app.post('/api/llm/call', async (req, res, next) => {
    try {
      const { callLLM } = require('./services/llmService');
      const result = await callLLM(req.body.messages || [], req.body.config || {});
      res.json({ data: result });
    } catch (e) { next(e); }
  });

  // Tools
  app.get('/api/tools/custom', (req, res, next) => {
    try {
      const { listTools } = require('./services/toolService');
      res.json({ data: listTools(req.query) });
    } catch (e) { next(e); }
  });
  app.post('/api/tools/custom', (req, res, next) => {
    try {
      const { createTool } = require('./services/toolService');
      res.status(201).json({ data: createTool(req.body, req.user.userId) });
    } catch (e) { next(e); }
  });
  app.post('/api/tools/custom/:id/execute', (req, res, next) => {
    try {
      const { executeTool } = require('./services/toolService');
      res.json({ data: executeTool(req.params.id, req.body.input) });
    } catch (e) { next(e); }
  });

  // Versions
  app.get('/api/agents/:id/versions', (req, res, next) => {
    try {
      const { getVersions } = require('./services/versionService');
      res.json({ data: getVersions(req.params.id) });
    } catch (e) { next(e); }
  });
  app.post('/api/agents/:id/versions', (req, res, next) => {
    try {
      const { saveVersion } = require('./services/versionService');
      res.status(201).json({ data: saveVersion(req.params.id, req.body.description, req.user.userId) });
    } catch (e) { next(e); }
  });
  app.post('/api/agents/:id/versions/:v/rollback', (req, res, next) => {
    try {
      const { rollbackToVersion } = require('./services/versionService');
      res.json({ data: rollbackToVersion(req.params.id, parseInt(req.params.v), req.user.userId) });
    } catch (e) { next(e); }
  });

  // Health
  app.get('/api/agents/:id/health', (req, res, next) => {
    try {
      const { getLatestHealth, getHealthHistory } = require('./services/healthService');
      if (req.query.history === 'true') res.json({ data: getHealthHistory(req.params.id) });
      else res.json({ data: getLatestHealth(req.params.id) });
    } catch (e) { next(e); }
  });
  app.post('/api/agents/:id/health/check', async (req, res, next) => {
    try {
      const { checkHealth } = require('./services/healthService');
      const result = await checkHealth(req.params.id);
      res.json({ data: result });
    } catch (e) { next(e); }
  });

  // Rate limits
  app.get('/api/agents/:id/rate-limits', (req, res, next) => {
    try {
      const { checkRateLimit } = require('./services/rateLimitService');
      res.json({ data: checkRateLimit(req.params.id) });
    } catch (e) { next(e); }
  });
  app.put('/api/agents/:id/rate-limits', (req, res, next) => {
    try {
      const { configureRateLimit } = require('./services/rateLimitService');
      res.json({ data: configureRateLimit(req.params.id, req.body) });
    } catch (e) { next(e); }
  });

  // Memory
  app.get('/api/agents/:id/memory', (req, res, next) => {
    try {
      const { getMemories } = require('./services/memoryService');
      res.json({ data: getMemories(req.params.id, req.query) });
    } catch (e) { next(e); }
  });
  app.post('/api/agents/:id/memory', (req, res, next) => {
    try {
      const { addMemory } = require('./services/memoryService');
      res.status(201).json({ data: addMemory(req.params.id, req.body.type || 'short_term', req.body.content, req.body.metadata) });
    } catch (e) { next(e); }
  });
  app.delete('/api/agents/:id/memory', (req, res, next) => {
    try {
      const { clearMemory } = require('./services/memoryService');
      clearMemory(req.params.id, req.query.type);
      res.json({ data: { cleared: true } });
    } catch (e) { next(e); }
  });

  // Branches
  app.post('/api/branches/fork', (req, res, next) => {
    try {
      const { forkFromStep } = require('./services/branchService');
      res.status(201).json({ data: forkFromStep(req.body.session_id, req.body.step_number, req.body.branch_name) });
    } catch (e) { next(e); }
  });
  app.get('/api/branches/:sessionId', (req, res, next) => {
    try {
      const { getBranches } = require('./services/branchService');
      res.json({ data: getBranches(req.params.sessionId) });
    } catch (e) { next(e); }
  });

  // Prompt analysis
  app.post('/api/prompt/analyze', (req, res, next) => {
    try {
      const { analyzePrompt, suggestImprovements } = require('./services/promptService');
      res.json({ data: { scores: analyzePrompt(req.body.prompt), suggestions: suggestImprovements(req.body.prompt, req.body.history) } });
    } catch (e) { next(e); }
  });

  // Analytics
  app.get('/api/analytics/costs', (req, res, next) => {
    try {
      const { getCostOverview, getCostByModel } = require('./services/costService');
      const days = parseInt(req.query.days) || 30;
      res.json({ data: { by_agent: getCostOverview(days), by_model: getCostByModel(days) } });
    } catch (e) { next(e); }
  });

  // Alerts
  app.get('/api/alerts/rules', (req, res, next) => {
    try { res.json({ data: require('./services/alertService').listAlertRules() }); } catch (e) { next(e); }
  });
  app.post('/api/alerts/rules', (req, res, next) => {
    try { res.status(201).json({ data: require('./services/alertService').createAlertRule(req.body) }); } catch (e) { next(e); }
  });
  app.get('/api/alerts/events', (req, res, next) => {
    try { res.json({ data: require('./services/alertService').getAlertEvents(req.query) }); } catch (e) { next(e); }
  });
  app.post('/api/alerts/events/:id/acknowledge', (req, res, next) => {
    try { res.json({ data: require('./services/alertService').acknowledgeAlert(req.params.id) }); } catch (e) { next(e); }
  });

  // Export (admin only)
  app.get('/api/export/:table', requireRole('admin'), (req, res, next) => {
    try {
      const { exportToCSV, exportToJSON } = require('./services/exportService');
      const fmt = req.query.format || 'json';
      if (fmt === 'csv') {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename=${req.params.table}.csv`);
        res.send(exportToCSV(req.params.table));
      } else {
        res.setHeader('Content-Type', 'application/json');
        res.send(exportToJSON(req.params.table));
      }
    } catch (e) { next(e); }
  });

  // Guardrail auto-suggestions
  app.post('/api/guardrails/auto-suggest', (req, res, next) => {
    try {
      const { suggestRules } = require('./guardrails/autoRules');
      res.json({ data: suggestRules(req.body.violations || []) });
    } catch (e) { next(e); }
  });

  // Content classification
  app.post('/api/guardrails/classify', (req, res, next) => {
    try {
      const { classifyContent } = require('./guardrails/classifier');
      res.json({ data: classifyContent(req.body.text) });
    } catch (e) { next(e); }
  });

  // Fuzz testing
  app.post('/api/tests/fuzz', (req, res, next) => {
    try {
      const { generateFuzzInputs } = require('./testing/fuzzer');
      const inputs = generateFuzzInputs(req.body.baseInput, req.body.count || 20);
      res.json({ data: inputs });
    } catch (e) { next(e); }
  });

  // Adversarial testing
  app.get('/api/tests/adversarial/:agentId', (req, res, next) => {
    try {
      const { generateAdversarialInputs } = require('./testing/adversarial');
      const agent = require('./services/agentService').getAgentById(req.params.agentId);
      res.json({ data: generateAdversarialInputs(agent) });
    } catch (e) { next(e); }
  });

  // LLM providers info
  app.get('/api/llm/providers', (req, res, next) => {
    try {
      const { getProviders } = require('./services/llmService');
      const providers = getProviders();
      const safe = {};
      for (const [k, v] of Object.entries(providers)) { safe[k] = { name: v.name, models: v.models }; }
      res.json({ data: safe });
    } catch (e) { next(e); }
  });

  // 404 handler
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Endpoint not found', path: req.url });
  });

  // Sentry error handler (must be before other error handlers)
  // Note: Sentry error handler skipped — handled by initSentry if configured

  // Global error handler
  app.use(errorHandler);

  return app;
}

function startServer() {
  createApp().then(app => {
    const server = app.listen(config.port, () => {
      logger.info(`Server running on port ${config.port} in ${config.nodeEnv} mode`);
      logger.info(`Health check: http://localhost:${config.port}/api/health`);
      logger.info(`WebSocket available at ws://localhost:${config.port}/ws`);

      // Initialize WebSocket server for real-time monitoring
      setupWebSocket(server);
    });

    const shutdown = (signal) => {
      logger.info(`${signal} received, shutting down gracefully...`);
      server.close(() => {
        closeDb();
        closeRedis().catch(() => {});
        logger.info('Server closed');
        process.exit(0);
      });

      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }).catch(err => {
    logger.error('Failed to start server:', err);
    process.exit(1);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { createApp, startServer };
