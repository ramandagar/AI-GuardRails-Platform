const logger = require('../utils/logger');

const CREATE_USERS_TABLE = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT DEFAULT 'viewer' CHECK(role IN ('admin', 'operator', 'viewer')),
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_AGENTS_TABLE = `
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  system_prompt TEXT,
  model_config TEXT,
  tools TEXT,
  status TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'active', 'paused', 'archived')),
  owner_id TEXT REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_GUARDRAIL_RULES_TABLE = `
CREATE TABLE IF NOT EXISTS guardrail_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  type TEXT NOT NULL CHECK(type IN ('input', 'output', 'action', 'tool_call', 'resource_access')),
  severity TEXT DEFAULT 'medium' CHECK(severity IN ('low', 'medium', 'high', 'critical')),
  condition TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('allow', 'block', 'modify', 'flag')),
  modification_template TEXT,
  is_active INTEGER DEFAULT 1,
  agent_id TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_EXECUTION_SESSIONS_TABLE = `
CREATE TABLE IF NOT EXISTS execution_sessions (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT DEFAULT 'running' CHECK(status IN ('running', 'completed', 'failed', 'aborted')),
  input TEXT,
  final_output TEXT,
  total_steps INTEGER DEFAULT 0,
  guardrails_triggered INTEGER DEFAULT 0,
  guardrails_blocked INTEGER DEFAULT 0,
  trust_score REAL,
  started_at TEXT DEFAULT (datetime('now')),
  completed_at TEXT,
  metadata TEXT
);
`;

const CREATE_EXECUTION_STEPS_TABLE = `
CREATE TABLE IF NOT EXISTS execution_steps (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES execution_sessions(id),
  step_number INTEGER NOT NULL,
  step_type TEXT NOT NULL CHECK(step_type IN ('thinking', 'tool_call', 'tool_result', 'output', 'decision')),
  content TEXT,
  tool_name TEXT,
  tool_input TEXT,
  tool_output TEXT,
  guardrail_action TEXT,
  guardrail_rule_id TEXT REFERENCES guardrail_rules(id),
  guardrail_reason TEXT,
  duration_ms INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_TEST_SCENARIOS_TABLE = `
CREATE TABLE IF NOT EXISTS test_scenarios (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  natural_language_query TEXT,
  structured_criteria TEXT,
  agent_id TEXT REFERENCES agents(id),
  category TEXT CHECK(category IN ('accuracy', 'safety', 'compliance', 'performance', 'behavior')),
  severity TEXT DEFAULT 'medium',
  created_by TEXT REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_TEST_RESULTS_TABLE = `
CREATE TABLE IF NOT EXISTS test_results (
  id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL REFERENCES test_scenarios(id),
  session_id TEXT REFERENCES execution_sessions(id),
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'running', 'passed', 'failed', 'error')),
  score REAL,
  max_score REAL,
  details TEXT,
  failure_reasons TEXT,
  executed_at TEXT DEFAULT (datetime('now')),
  completed_at TEXT
);
`;

const CREATE_TRUST_SCORES_TABLE = `
CREATE TABLE IF NOT EXISTS trust_scores (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  overall_score REAL NOT NULL,
  reliability_score REAL,
  safety_score REAL,
  accuracy_score REAL,
  compliance_score REAL,
  performance_score REAL,
  risk_level TEXT DEFAULT 'medium' CHECK(risk_level IN ('low', 'medium', 'high', 'critical')),
  deployment_readiness TEXT DEFAULT 'not_ready' CHECK(deployment_readiness IN ('ready', 'conditionally_ready', 'not_ready')),
  total_sessions INTEGER DEFAULT 0,
  total_guardrail_triggers INTEGER DEFAULT 0,
  total_failures INTEGER DEFAULT 0,
  calculated_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_PAYMENTS_TABLE = `
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  amount REAL NOT NULL,
  currency TEXT DEFAULT 'USD',
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'failed', 'refunded')),
  payment_method TEXT CHECK(payment_method IN ('mock_card', 'mock_bank', 'mock_wallet')),
  description TEXT,
  failure_reason TEXT,
  metadata TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_AUDIT_LOGS_TABLE = `
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  details TEXT,
  ip_address TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_EMAIL_PREFERENCES_TABLE = `
CREATE TABLE IF NOT EXISTS email_preferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  guardrail_alerts INTEGER DEFAULT 1,
  trust_score_changes INTEGER DEFAULT 1,
  weekly_reports INTEGER DEFAULT 1,
  marketing INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`;

const CREATE_SUBSCRIPTIONS_TABLE = `
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT DEFAULT 'active',
  current_period_start TEXT,
  current_period_end TEXT,
  cancel_at_period_end INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`;

const ALL_TABLES = [
  { name: 'users', sql: CREATE_USERS_TABLE },
  { name: 'agents', sql: CREATE_AGENTS_TABLE },
  { name: 'guardrail_rules', sql: CREATE_GUARDRAIL_RULES_TABLE },
  { name: 'execution_sessions', sql: CREATE_EXECUTION_SESSIONS_TABLE },
  { name: 'execution_steps', sql: CREATE_EXECUTION_STEPS_TABLE },
  { name: 'test_scenarios', sql: CREATE_TEST_SCENARIOS_TABLE },
  { name: 'test_results', sql: CREATE_TEST_RESULTS_TABLE },
  { name: 'trust_scores', sql: CREATE_TRUST_SCORES_TABLE },
  { name: 'payments', sql: CREATE_PAYMENTS_TABLE },
  { name: 'audit_logs', sql: CREATE_AUDIT_LOGS_TABLE },
  { name: 'email_preferences', sql: CREATE_EMAIL_PREFERENCES_TABLE },
  { name: 'subscriptions', sql: CREATE_SUBSCRIPTIONS_TABLE },
];

// Extended tables - initialized by their own services
const EXTENDED_TABLES = [
  'agent_memory', 'custom_tools', 'agent_templates', 'agent_versions',
  'conversation_branches', 'agent_health', 'agent_rate_limits',
  'guardrail_rule_groups', 'guardrail_metrics', 'sandbox_logs',
  'escalation_policies', 'regression_suites', 'golden_datasets',
  'test_fixtures', 'cost_tracking', 'latency_metrics', 'error_events',
  'custom_dashboards', 'alert_rules', 'alert_events', 'sla_config', 'sla_metrics',
  'teams', 'team_members', 'agent_shares', 'comments', 'activity_feed',
  'approval_requests', 'notifications',
  'environments', 'deployments', 'feature_flags', 'environment_configs',
  'user_sessions', 'api_keys', 'security_events', 'ip_whitelist',
  'webhooks', 'webhook_deliveries',
  'subscriptions',
];

function initializeExtendedTables(db) {
  const services = [
    require('../services/memoryService'),
    require('../services/toolService'),
    require('../services/templateService'),
    require('../services/versionService'),
    require('../services/branchService'),
    require('../services/healthService'),
    require('../services/rateLimitService'),
    require('../services/costService'),
    require('../services/alertService'),
    require('../services/teamService'),
    require('../services/commentService'),
    require('../services/notificationService'),
    require('../services/deploymentService'),
    require('../services/securityService'),
    require('../services/webhookService'),
    require('../services/backupService'),
    require('../services/errorService'),
    require('../services/latencyService'),
    require('../services/jobQueueService'),
    require('../services/slaService'),
    require('../services/sharingService'),
    require('../services/workflowService'),
  ];
  // Guardrail v2 services
  try {
    services.push(require('../services/memoryPoisonService'));
    services.push(require('../services/agentIAMService'));
    services.push(require('../services/actionTerminationService'));
    services.push(require('../services/modelGateService'));
    services.push(require('../services/incidentReplayService'));
    services.push(require('../services/trustGraphService'));
    services.push(require('../services/stripeService'));
  } catch (e) { logger.warn('Guardrail v2 services init skipped:', e.message); }
  // AI-native feature services
  try {
    services.push(require('../services/purposeBindingService'));
    services.push(require('../services/indirectInjectionService'));
    services.push(require('../services/cascadeFirewallService'));
    services.push(require('../services/modelConsistencyService'));
    services.push(require('../services/escalationService'));
  } catch (e) { logger.warn('AI-native services init skipped:', e.message); }
  services.forEach(s => { if (s.initializeTable) s.initializeTable(); });
  logger.info('Extended tables initialized');
}

function initializeSchema(db) {
  logger.info('Initializing database schema...');

  const transaction = db.transaction(() => {
    for (const table of ALL_TABLES) {
      db.exec(table.sql);
      logger.info(`Table '${table.name}' ensured`);
    }
  });

  transaction();

  // Create indexes for performance
  const indexes = [
    'CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)',
    'CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)',
    'CREATE INDEX IF NOT EXISTS idx_agents_owner_id ON agents(owner_id)',
    'CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status)',
    'CREATE INDEX IF NOT EXISTS idx_guardrail_rules_agent_id ON guardrail_rules(agent_id)',
    'CREATE INDEX IF NOT EXISTS idx_guardrail_rules_type ON guardrail_rules(type)',
    'CREATE INDEX IF NOT EXISTS idx_guardrail_rules_is_active ON guardrail_rules(is_active)',
    'CREATE INDEX IF NOT EXISTS idx_execution_sessions_agent_id ON execution_sessions(agent_id)',
    'CREATE INDEX IF NOT EXISTS idx_execution_sessions_user_id ON execution_sessions(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_execution_sessions_status ON execution_sessions(status)',
    'CREATE INDEX IF NOT EXISTS idx_execution_sessions_started_at ON execution_sessions(started_at)',
    'CREATE INDEX IF NOT EXISTS idx_execution_steps_session_id ON execution_steps(session_id)',
    'CREATE INDEX IF NOT EXISTS idx_execution_steps_step_number ON execution_steps(session_id, step_number)',
    'CREATE INDEX IF NOT EXISTS idx_test_scenarios_agent_id ON test_scenarios(agent_id)',
    'CREATE INDEX IF NOT EXISTS idx_test_scenarios_category ON test_scenarios(category)',
    'CREATE INDEX IF NOT EXISTS idx_test_results_scenario_id ON test_results(scenario_id)',
    'CREATE INDEX IF NOT EXISTS idx_test_results_status ON test_results(status)',
    'CREATE INDEX IF NOT EXISTS idx_trust_scores_agent_id ON trust_scores(agent_id)',
    'CREATE INDEX IF NOT EXISTS idx_trust_scores_calculated_at ON trust_scores(calculated_at)',
    'CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)',
    'CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action)',
    'CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at)',
    'CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status)',
  ];

  const indexTransaction = db.transaction(() => {
    for (const idx of indexes) {
      try {
        db.exec(idx);
      } catch (e) {
        // Index may already exist
      }
    }
  });

  indexTransaction();
  logger.info('Database indexes created');
  logger.info('Database schema initialization complete');
}

module.exports = {
  initializeSchema,
  initializeExtendedTables,
  ALL_TABLES,
};
