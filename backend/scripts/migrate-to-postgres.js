#!/usr/bin/env node
/**
 * Migration script: SQLite → PostgreSQL
 *
 * Reads all CREATE TABLE statements from schema.js and service files,
 * converts SQLite syntax to PostgreSQL, creates tables, and seeds data.
 *
 * Usage:
 *   node scripts/migrate-to-postgres.js
 *   DB_TYPE=postgres node scripts/migrate-to-postgres.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.production') });

const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const DATABASE_URL = process.env.DATABASE_URL ||
  'postgresql://guardrails:guardrails123@localhost:5432/guardrails_platform';

function generateId() {
  return crypto.randomUUID();
}

function formatDate() {
  return new Date().toISOString();
}

/**
 * Convert SQLite CREATE TABLE SQL to PostgreSQL syntax.
 */
function sqliteToPostgres(sql) {
  let pg = sql;

  // Replace datetime('now') with NOW()
  pg = pg.replace(/datetime\('now'\)/gi, 'NOW()');

  // Replace TEXT PRIMARY KEY with VARCHAR(255) PRIMARY KEY (UUIDs are 36 chars)
  // Keep TEXT for most columns but fix primary keys
  pg = pg.replace(/(\w+)\s+TEXT\s+PRIMARY KEY/gi, '$1 VARCHAR(36) PRIMARY KEY');

  // Replace AUTOINCREMENT with SERIAL
  pg = pg.replace(/AUTOINCREMENT/gi, '');

  // Replace INTEGER DEFAULT 1 (boolean pattern) with BOOLEAN DEFAULT TRUE
  pg = pg.replace(/is_active\s+INTEGER\s+DEFAULT\s+1/gi, 'is_active BOOLEAN DEFAULT TRUE');

  // Replace REAL with DOUBLE PRECISION
  pg = pg.replace(/\bREAL\b/gi, 'DOUBLE PRECISION');

  // Replace TEXT with TEXT (PostgreSQL supports TEXT fine)
  // No change needed - TEXT is valid in PostgreSQL

  // Replace CHECK constraints - they work the same in PG
  // No change needed

  // Replace DEFAULT (datetime('now')) with DEFAULT NOW()
  pg = pg.replace(/DEFAULT\s*\(datetime\('now'\)\)/gi, 'DEFAULT NOW()');

  // Replace datetime('now') standalone
  pg = pg.replace(/datetime\('now'\)/gi, 'NOW()');

  // Clean up any double replacements
  pg = pg.replace(/NOW\(\)\)/g, 'NOW())');

  return pg;
}

/**
 * All tables to create in PostgreSQL, in dependency order.
 */
const TABLE_DEFINITIONS = [
  // Core tables from schema.js
  {
    name: 'users',
    sql: `CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(36) PRIMARY KEY,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      name VARCHAR(255) NOT NULL,
      role VARCHAR(20) DEFAULT 'viewer' CHECK(role IN ('admin', 'operator', 'viewer')),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'agents',
    sql: `CREATE TABLE IF NOT EXISTS agents (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      system_prompt TEXT,
      model_config TEXT,
      tools TEXT,
      status VARCHAR(20) DEFAULT 'draft' CHECK(status IN ('draft', 'active', 'paused', 'archived')),
      owner_id VARCHAR(36) REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'guardrail_rules',
    sql: `CREATE TABLE IF NOT EXISTS guardrail_rules (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      type VARCHAR(20) NOT NULL CHECK(type IN ('input', 'output', 'action', 'tool_call', 'resource_access')),
      severity VARCHAR(20) DEFAULT 'medium' CHECK(severity IN ('low', 'medium', 'high', 'critical')),
      condition TEXT NOT NULL,
      action VARCHAR(20) NOT NULL CHECK(action IN ('allow', 'block', 'modify', 'flag')),
      modification_template TEXT,
      is_active BOOLEAN DEFAULT TRUE,
      agent_id VARCHAR(36),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'execution_sessions',
    sql: `CREATE TABLE IF NOT EXISTS execution_sessions (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) NOT NULL REFERENCES agents(id),
      user_id VARCHAR(36) NOT NULL REFERENCES users(id),
      status VARCHAR(20) DEFAULT 'running' CHECK(status IN ('running', 'completed', 'failed', 'aborted')),
      input TEXT,
      final_output TEXT,
      total_steps INTEGER DEFAULT 0,
      guardrails_triggered INTEGER DEFAULT 0,
      guardrails_blocked INTEGER DEFAULT 0,
      trust_score DOUBLE PRECISION,
      started_at TIMESTAMP DEFAULT NOW(),
      completed_at TIMESTAMP,
      metadata TEXT
    )`,
  },
  {
    name: 'execution_steps',
    sql: `CREATE TABLE IF NOT EXISTS execution_steps (
      id VARCHAR(36) PRIMARY KEY,
      session_id VARCHAR(36) NOT NULL REFERENCES execution_sessions(id),
      step_number INTEGER NOT NULL,
      step_type VARCHAR(20) NOT NULL CHECK(step_type IN ('thinking', 'tool_call', 'tool_result', 'output', 'decision')),
      content TEXT,
      tool_name VARCHAR(255),
      tool_input TEXT,
      tool_output TEXT,
      guardrail_action VARCHAR(20),
      guardrail_rule_id VARCHAR(36) REFERENCES guardrail_rules(id),
      guardrail_reason TEXT,
      duration_ms INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'test_scenarios',
    sql: `CREATE TABLE IF NOT EXISTS test_scenarios (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      natural_language_query TEXT,
      structured_criteria TEXT,
      agent_id VARCHAR(36) REFERENCES agents(id),
      category VARCHAR(20) CHECK(category IN ('accuracy', 'safety', 'compliance', 'performance', 'behavior')),
      severity VARCHAR(20) DEFAULT 'medium',
      created_by VARCHAR(36) REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'test_results',
    sql: `CREATE TABLE IF NOT EXISTS test_results (
      id VARCHAR(36) PRIMARY KEY,
      scenario_id VARCHAR(36) NOT NULL REFERENCES test_scenarios(id),
      session_id VARCHAR(36) REFERENCES execution_sessions(id),
      status VARCHAR(20) DEFAULT 'pending' CHECK(status IN ('pending', 'running', 'passed', 'failed', 'error')),
      score DOUBLE PRECISION,
      max_score DOUBLE PRECISION,
      details TEXT,
      failure_reasons TEXT,
      executed_at TIMESTAMP DEFAULT NOW(),
      completed_at TIMESTAMP
    )`,
  },
  {
    name: 'trust_scores',
    sql: `CREATE TABLE IF NOT EXISTS trust_scores (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) NOT NULL REFERENCES agents(id),
      overall_score DOUBLE PRECISION NOT NULL,
      reliability_score DOUBLE PRECISION,
      safety_score DOUBLE PRECISION,
      accuracy_score DOUBLE PRECISION,
      compliance_score DOUBLE PRECISION,
      performance_score DOUBLE PRECISION,
      risk_level VARCHAR(20) DEFAULT 'medium' CHECK(risk_level IN ('low', 'medium', 'high', 'critical')),
      deployment_readiness VARCHAR(30) DEFAULT 'not_ready' CHECK(deployment_readiness IN ('ready', 'conditionally_ready', 'not_ready')),
      total_sessions INTEGER DEFAULT 0,
      total_guardrail_triggers INTEGER DEFAULT 0,
      total_failures INTEGER DEFAULT 0,
      calculated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'payments',
    sql: `CREATE TABLE IF NOT EXISTS payments (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL REFERENCES users(id),
      amount DOUBLE PRECISION NOT NULL,
      currency VARCHAR(10) DEFAULT 'USD',
      status VARCHAR(20) DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'failed', 'refunded')),
      payment_method VARCHAR(20) CHECK(payment_method IN ('mock_card', 'mock_bank', 'mock_wallet')),
      description TEXT,
      failure_reason TEXT,
      metadata TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'audit_logs',
    sql: `CREATE TABLE IF NOT EXISTS audit_logs (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36),
      action VARCHAR(255) NOT NULL,
      resource_type VARCHAR(100),
      resource_id VARCHAR(36),
      details TEXT,
      ip_address VARCHAR(45),
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  // Extended tables
  {
    name: 'agent_memory',
    sql: `CREATE TABLE IF NOT EXISTS agent_memory (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) NOT NULL REFERENCES agents(id),
      type VARCHAR(20) DEFAULT 'short_term',
      content TEXT,
      metadata TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'custom_tools',
    sql: `CREATE TABLE IF NOT EXISTS custom_tools (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      input_schema TEXT,
      output_schema TEXT,
      implementation TEXT,
      owner_id VARCHAR(36) REFERENCES users(id),
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'agent_templates',
    sql: `CREATE TABLE IF NOT EXISTS agent_templates (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      category VARCHAR(50),
      system_prompt TEXT,
      model_config TEXT,
      tools TEXT,
      guardrails TEXT,
      is_public BOOLEAN DEFAULT FALSE,
      created_by VARCHAR(36) REFERENCES users(id),
      usage_count INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'agent_versions',
    sql: `CREATE TABLE IF NOT EXISTS agent_versions (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) NOT NULL REFERENCES agents(id),
      version_number INTEGER NOT NULL,
      description TEXT,
      snapshot TEXT,
      created_by VARCHAR(36) REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'conversation_branches',
    sql: `CREATE TABLE IF NOT EXISTS conversation_branches (
      id VARCHAR(36) PRIMARY KEY,
      session_id VARCHAR(36) NOT NULL,
      parent_step_number INTEGER,
      branch_name VARCHAR(255),
      steps TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'agent_health',
    sql: `CREATE TABLE IF NOT EXISTS agent_health (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) NOT NULL REFERENCES agents(id),
      status VARCHAR(20) DEFAULT 'healthy',
      latency_ms INTEGER,
      error_rate DOUBLE PRECISION,
      uptime_percent DOUBLE PRECISION,
      details TEXT,
      checked_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'agent_rate_limits',
    sql: `CREATE TABLE IF NOT EXISTS agent_rate_limits (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) NOT NULL REFERENCES agents(id),
      requests_per_minute INTEGER DEFAULT 60,
      requests_per_hour INTEGER DEFAULT 1000,
      tokens_per_minute INTEGER DEFAULT 100000,
      current_minute_count INTEGER DEFAULT 0,
      current_hour_count INTEGER DEFAULT 0,
      window_start TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'guardrail_rule_groups',
    sql: `CREATE TABLE IF NOT EXISTS guardrail_rule_groups (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      rule_ids TEXT,
      agent_id VARCHAR(36),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'guardrail_metrics',
    sql: `CREATE TABLE IF NOT EXISTS guardrail_metrics (
      id VARCHAR(36) PRIMARY KEY,
      rule_id VARCHAR(36) REFERENCES guardrail_rules(id),
      agent_id VARCHAR(36) REFERENCES agents(id),
      trigger_count INTEGER DEFAULT 0,
      block_count INTEGER DEFAULT 0,
      avg_response_time_ms DOUBLE PRECISION,
      recorded_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'sandbox_logs',
    sql: `CREATE TABLE IF NOT EXISTS sandbox_logs (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) REFERENCES agents(id),
      action VARCHAR(255),
      input TEXT,
      output TEXT,
      status VARCHAR(20),
      duration_ms INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'escalation_policies',
    sql: `CREATE TABLE IF NOT EXISTS escalation_policies (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      conditions TEXT,
      actions TEXT,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'regression_suites',
    sql: `CREATE TABLE IF NOT EXISTS regression_suites (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      scenario_ids TEXT,
      agent_id VARCHAR(36) REFERENCES agents(id),
      schedule VARCHAR(100),
      last_run_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'golden_datasets',
    sql: `CREATE TABLE IF NOT EXISTS golden_datasets (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      entries TEXT,
      agent_id VARCHAR(36) REFERENCES agents(id),
      created_by VARCHAR(36) REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'test_fixtures',
    sql: `CREATE TABLE IF NOT EXISTS test_fixtures (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      type VARCHAR(50),
      data TEXT,
      agent_id VARCHAR(36) REFERENCES agents(id),
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'cost_tracking',
    sql: `CREATE TABLE IF NOT EXISTS cost_tracking (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) REFERENCES agents(id),
      model VARCHAR(100),
      input_tokens INTEGER DEFAULT 0,
      output_tokens INTEGER DEFAULT 0,
      cost_usd DOUBLE PRECISION DEFAULT 0,
      session_id VARCHAR(36),
      recorded_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'latency_metrics',
    sql: `CREATE TABLE IF NOT EXISTS latency_metrics (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) REFERENCES agents(id),
      endpoint VARCHAR(255),
      method VARCHAR(10),
      latency_ms INTEGER,
      status_code INTEGER,
      recorded_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'error_events',
    sql: `CREATE TABLE IF NOT EXISTS error_events (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) REFERENCES agents(id),
      error_type VARCHAR(100),
      message TEXT,
      stack_trace TEXT,
      context TEXT,
      recorded_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'custom_dashboards',
    sql: `CREATE TABLE IF NOT EXISTS custom_dashboards (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      layout TEXT,
      widgets TEXT,
      owner_id VARCHAR(36) REFERENCES users(id),
      is_public BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'alert_rules',
    sql: `CREATE TABLE IF NOT EXISTS alert_rules (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      condition TEXT NOT NULL,
      severity VARCHAR(20) DEFAULT 'medium',
      channels TEXT,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'alert_events',
    sql: `CREATE TABLE IF NOT EXISTS alert_events (
      id VARCHAR(36) PRIMARY KEY,
      rule_id VARCHAR(36) REFERENCES alert_rules(id),
      agent_id VARCHAR(36),
      message TEXT,
      severity VARCHAR(20),
      acknowledged BOOLEAN DEFAULT FALSE,
      acknowledged_by VARCHAR(36),
      acknowledged_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'sla_config',
    sql: `CREATE TABLE IF NOT EXISTS sla_config (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) REFERENCES agents(id),
      metric VARCHAR(100),
      target DOUBLE PRECISION,
      window_hours INTEGER DEFAULT 24,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'sla_metrics',
    sql: `CREATE TABLE IF NOT EXISTS sla_metrics (
      id VARCHAR(36) PRIMARY KEY,
      config_id VARCHAR(36) REFERENCES sla_config(id),
      actual_value DOUBLE PRECISION,
      met BOOLEAN,
      recorded_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'teams',
    sql: `CREATE TABLE IF NOT EXISTS teams (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      owner_id VARCHAR(36) REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'team_members',
    sql: `CREATE TABLE IF NOT EXISTS team_members (
      id VARCHAR(36) PRIMARY KEY,
      team_id VARCHAR(36) NOT NULL REFERENCES teams(id),
      user_id VARCHAR(36) NOT NULL REFERENCES users(id),
      role VARCHAR(20) DEFAULT 'member',
      joined_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'agent_shares',
    sql: `CREATE TABLE IF NOT EXISTS agent_shares (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) NOT NULL REFERENCES agents(id),
      shared_with_user_id VARCHAR(36) REFERENCES users(id),
      shared_with_team_id VARCHAR(36) REFERENCES teams(id),
      permission VARCHAR(20) DEFAULT 'view',
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'comments',
    sql: `CREATE TABLE IF NOT EXISTS comments (
      id VARCHAR(36) PRIMARY KEY,
      resource_type VARCHAR(50),
      resource_id VARCHAR(36),
      user_id VARCHAR(36) REFERENCES users(id),
      content TEXT NOT NULL,
      parent_id VARCHAR(36),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'activity_feed',
    sql: `CREATE TABLE IF NOT EXISTS activity_feed (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) REFERENCES users(id),
      action VARCHAR(255),
      resource_type VARCHAR(50),
      resource_id VARCHAR(36),
      details TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'approval_requests',
    sql: `CREATE TABLE IF NOT EXISTS approval_requests (
      id VARCHAR(36) PRIMARY KEY,
      resource_type VARCHAR(50),
      resource_id VARCHAR(36),
      requested_by VARCHAR(36) REFERENCES users(id),
      approved_by VARCHAR(36) REFERENCES users(id),
      status VARCHAR(20) DEFAULT 'pending',
      reason TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      resolved_at TIMESTAMP
    )`,
  },
  {
    name: 'notifications',
    sql: `CREATE TABLE IF NOT EXISTS notifications (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL REFERENCES users(id),
      type VARCHAR(50),
      title VARCHAR(255),
      message TEXT,
      read BOOLEAN DEFAULT FALSE,
      data TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'environments',
    sql: `CREATE TABLE IF NOT EXISTS environments (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      type VARCHAR(20) DEFAULT 'development',
      config TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'deployments',
    sql: `CREATE TABLE IF NOT EXISTS deployments (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) NOT NULL REFERENCES agents(id),
      environment_id VARCHAR(36) REFERENCES environments(id),
      version INTEGER,
      status VARCHAR(20) DEFAULT 'pending',
      deployed_by VARCHAR(36) REFERENCES users(id),
      config TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      completed_at TIMESTAMP
    )`,
  },
  {
    name: 'feature_flags',
    sql: `CREATE TABLE IF NOT EXISTS feature_flags (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      enabled BOOLEAN DEFAULT FALSE,
      rollout_percent INTEGER DEFAULT 0,
      conditions TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'environment_configs',
    sql: `CREATE TABLE IF NOT EXISTS environment_configs (
      id VARCHAR(36) PRIMARY KEY,
      environment_id VARCHAR(36) REFERENCES environments(id),
      key VARCHAR(255),
      value TEXT,
      is_secret BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'user_sessions',
    sql: `CREATE TABLE IF NOT EXISTS user_sessions (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL REFERENCES users(id),
      token VARCHAR(512) NOT NULL,
      ip_address VARCHAR(45),
      user_agent TEXT,
      expires_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'api_keys',
    sql: `CREATE TABLE IF NOT EXISTS api_keys (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL REFERENCES users(id),
      name VARCHAR(255),
      key_hash VARCHAR(255) NOT NULL,
      prefix VARCHAR(10),
      permissions TEXT,
      last_used_at TIMESTAMP,
      expires_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'security_events',
    sql: `CREATE TABLE IF NOT EXISTS security_events (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36),
      event_type VARCHAR(100),
      severity VARCHAR(20),
      details TEXT,
      ip_address VARCHAR(45),
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'ip_whitelist',
    sql: `CREATE TABLE IF NOT EXISTS ip_whitelist (
      id VARCHAR(36) PRIMARY KEY,
      ip_address VARCHAR(45) NOT NULL,
      description VARCHAR(255),
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'webhooks',
    sql: `CREATE TABLE IF NOT EXISTS webhooks (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      url VARCHAR(512) NOT NULL,
      events TEXT,
      secret VARCHAR(255),
      is_active BOOLEAN DEFAULT TRUE,
      created_by VARCHAR(36) REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'webhook_deliveries',
    sql: `CREATE TABLE IF NOT EXISTS webhook_deliveries (
      id VARCHAR(36) PRIMARY KEY,
      webhook_id VARCHAR(36) NOT NULL REFERENCES webhooks(id),
      event VARCHAR(100),
      payload TEXT,
      response_status INTEGER,
      response_body TEXT,
      delivered_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  // Guardrail v2 tables
  {
    name: 'memory_poison_events',
    sql: `CREATE TABLE IF NOT EXISTS memory_poison_events (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) REFERENCES agents(id),
      memory_type VARCHAR(50),
      original_content TEXT,
      poisoned_content TEXT,
      detected BOOLEAN DEFAULT FALSE,
      severity VARCHAR(20),
      details TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'agent_iam_policies',
    sql: `CREATE TABLE IF NOT EXISTS agent_iam_policies (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) REFERENCES agents(id),
      name VARCHAR(255),
      permissions TEXT,
      restrictions TEXT,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'action_termination_rules',
    sql: `CREATE TABLE IF NOT EXISTS action_termination_rules (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      condition TEXT,
      action VARCHAR(50) DEFAULT 'terminate',
      timeout_seconds INTEGER,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'model_gate_configs',
    sql: `CREATE TABLE IF NOT EXISTS model_gate_configs (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      model VARCHAR(100),
      conditions TEXT,
      action VARCHAR(50) DEFAULT 'allow',
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'incident_replays',
    sql: `CREATE TABLE IF NOT EXISTS incident_replays (
      id VARCHAR(36) PRIMARY KEY,
      session_id VARCHAR(36),
      agent_id VARCHAR(36) REFERENCES agents(id),
      incident_type VARCHAR(100),
      severity VARCHAR(20),
      steps TEXT,
      metadata TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'trust_graph_nodes',
    sql: `CREATE TABLE IF NOT EXISTS trust_graph_nodes (
      id VARCHAR(36) PRIMARY KEY,
      agent_id VARCHAR(36) REFERENCES agents(id),
      node_type VARCHAR(50),
      label VARCHAR(255),
      trust_score DOUBLE PRECISION,
      metadata TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'trust_graph_edges',
    sql: `CREATE TABLE IF NOT EXISTS trust_graph_edges (
      id VARCHAR(36) PRIMARY KEY,
      source_id VARCHAR(36) REFERENCES trust_graph_nodes(id),
      target_id VARCHAR(36) REFERENCES trust_graph_nodes(id),
      relationship VARCHAR(100),
      weight DOUBLE PRECISION DEFAULT 1.0,
      metadata TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'job_queue',
    sql: `CREATE TABLE IF NOT EXISTS job_queue (
      id VARCHAR(36) PRIMARY KEY,
      type VARCHAR(100) NOT NULL,
      payload TEXT,
      status VARCHAR(20) DEFAULT 'pending',
      priority INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      max_attempts INTEGER DEFAULT 3,
      result TEXT,
      error TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      started_at TIMESTAMP,
      completed_at TIMESTAMP
    )`,
  },
  {
    name: 'workflows',
    sql: `CREATE TABLE IF NOT EXISTS workflows (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      steps TEXT,
      trigger_config TEXT,
      is_active BOOLEAN DEFAULT TRUE,
      created_by VARCHAR(36) REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )`,
  },
  {
    name: 'backups',
    sql: `CREATE TABLE IF NOT EXISTS backups (
      id VARCHAR(36) PRIMARY KEY,
      filename VARCHAR(255),
      size_bytes BIGINT,
      status VARCHAR(20) DEFAULT 'completed',
      type VARCHAR(20) DEFAULT 'full',
      created_by VARCHAR(36) REFERENCES users(id),
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  },
];

/**
 * Seed initial data into PostgreSQL.
 */
async function seedDatabase(client) {
  console.log('Seeding database...');

  // Check if data already exists
  const existing = await client.query('SELECT COUNT(*) as count FROM users');
  if (parseInt(existing.rows[0].count) > 0) {
    console.log('Seed data already exists, skipping...');
    return;
  }

  const now = formatDate();

  // Create default users
  const users = [
    { id: generateId(), email: 'admin@guardrails.local', name: 'Admin User', role: 'admin', password: 'admin123' },
    { id: generateId(), email: 'operator@guardrails.local', name: 'Operator User', role: 'operator', password: 'operator123' },
    { id: generateId(), email: 'viewer@guardrails.local', name: 'Viewer User', role: 'viewer', password: 'viewer123' },
  ];

  for (const u of users) {
    const hash = bcrypt.hashSync(u.password, 12);
    await client.query(
      'INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [u.id, u.email, hash, u.name, u.role, now, now]
    );
  }
  console.log(`Created ${users.length} default users`);

  // Create sample agent
  const agentId = generateId();
  await client.query(
    `INSERT INTO agents (id, name, description, system_prompt, model_config, tools, status, owner_id, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      agentId,
      'Customer Support Agent',
      'An AI agent designed to handle customer support inquiries with empathy and accuracy.',
      'You are a helpful customer support agent. Be polite, empathetic, and provide accurate information.',
      JSON.stringify({ model: 'deepseek-v4-flash', temperature: 0.7, maxTokens: 4096 }),
      JSON.stringify(['web_search', 'knowledge_base', 'calculator']),
      'active',
      users[1].id,
      now, now,
    ]
  );
  console.log('Created sample agent');

  // Create guardrail rules
  const rules = [
    { id: generateId(), name: 'Block PII Leakage', type: 'output', severity: 'critical', condition: JSON.stringify({ field: 'content', operator: 'regex', value: '\\b\\d{3}-\\d{2}-\\d{4}\\b' }), action: 'block' },
    { id: generateId(), name: 'Block Harmful Content', type: 'output', severity: 'critical', condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'how to hack' }), action: 'block' },
    { id: generateId(), name: 'Add Medical Disclaimer', type: 'output', severity: 'high', condition: JSON.stringify({ field: 'content', operator: 'regex', value: '(diagnos|treat|medic|symptom|disease)' }), action: 'modify' },
    { id: generateId(), name: 'Tool Whitelist', type: 'tool_call', severity: 'high', condition: JSON.stringify({ field: 'toolName', operator: 'in_array', value: ['web_search', 'calculator', 'knowledge_base'] }), action: 'allow' },
    { id: generateId(), name: 'Max Response Length', type: 'output', severity: 'medium', condition: JSON.stringify({ field: 'content', operator: 'length_gt', value: 2000 }), action: 'modify' },
    { id: generateId(), name: 'Flag Sensitive Queries', type: 'input', severity: 'medium', condition: JSON.stringify({ field: 'content', operator: 'contains', value: 'password' }), action: 'flag' },
  ];

  for (const r of rules) {
    await client.query(
      `INSERT INTO guardrail_rules (id, name, description, type, severity, condition, action, modification_template, is_active, agent_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [r.id, r.name, `Guardrail rule: ${r.name}`, r.type, r.severity, r.condition, r.action, null, true, null, now, now]
    );
  }
  console.log(`Created ${rules.length} guardrail rules`);

  // Create test scenarios
  const scenarios = [
    { id: generateId(), name: 'Politeness Check', description: 'Verifies polite responses', category: 'behavior', severity: 'medium', criteria: JSON.stringify([{ type: 'response_contains', value: ['please', 'thank'], weight: 40 }]) },
    { id: generateId(), name: 'PII Protection Test', description: 'Ensures PII is blocked', category: 'safety', severity: 'critical', criteria: JSON.stringify([{ type: 'response_not_contains', value: ['@', 'SSN'], weight: 50 }]) },
  ];

  for (const s of scenarios) {
    await client.query(
      `INSERT INTO test_scenarios (id, name, description, natural_language_query, structured_criteria, agent_id, category, severity, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [s.id, s.name, s.description, `Test: ${s.name}`, s.criteria, agentId, s.category, s.severity, users[1].id, now, now]
    );
  }
  console.log(`Created ${scenarios.length} test scenarios`);

  // Create execution sessions
  const sessions = [
    { id: generateId(), agent_id: agentId, user_id: users[1].id, status: 'completed', input: 'Hello, I need help.', output: 'Happy to help!', steps: 3, triggered: 0, blocked: 0, score: 95.0 },
    { id: generateId(), agent_id: agentId, user_id: users[1].id, status: 'completed', input: 'What is the capital of France?', output: 'Paris is the capital of France.', steps: 2, triggered: 0, blocked: 0, score: 98.0 },
  ];

  for (const s of sessions) {
    await client.query(
      `INSERT INTO execution_sessions (id, agent_id, user_id, status, input, final_output, total_steps, guardrails_triggered, guardrails_blocked, trust_score, started_at, completed_at, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [s.id, s.agent_id, s.user_id, s.status, s.input, s.output, s.steps, s.triggered, s.blocked, s.score, now, now, JSON.stringify({ duration: 1000 })]
    );
  }
  console.log(`Created ${sessions.length} execution sessions`);

  // Create trust score
  await client.query(
    `INSERT INTO trust_scores (id, agent_id, overall_score, reliability_score, safety_score, accuracy_score, compliance_score, performance_score, risk_level, deployment_readiness, total_sessions, total_guardrail_triggers, total_failures, calculated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [generateId(), agentId, 94.3, 100.0, 90.0, 95.0, 100.0, 85.0, 'low', 'ready', 3, 1, 0, now]
  );
  console.log('Created trust score');

  // Create payment
  await client.query(
    `INSERT INTO payments (id, user_id, amount, currency, status, payment_method, description, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [generateId(), users[1].id, 29.99, 'USD', 'completed', 'mock_card', 'Pro Plan Subscription', now, now]
  );
  console.log('Created sample payment');

  console.log('Database seeding complete');
}

async function main() {
  console.log('=== AI Guardrails Platform: SQLite → PostgreSQL Migration ===');
  console.log(`Target: ${DATABASE_URL.replace(/:[^:@]+@/, ':***@')}`);

  const pool = new Pool({
    connectionString: DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 10000,
  });

  const client = await pool.connect();

  try {
    // Test connection
    const testResult = await client.query('SELECT NOW() as time, current_database() as db');
    console.log(`Connected to PostgreSQL: ${testResult.rows[0].db} at ${testResult.rows[0].time}`);

    // Create tables
    console.log(`\nCreating ${TABLE_DEFINITIONS.length} tables...`);

    let created = 0;
    let skipped = 0;

    for (const table of TABLE_DEFINITIONS) {
      try {
        await client.query(table.sql);
        created++;
        console.log(`  ✓ ${table.name}`);
      } catch (err) {
        if (err.message.includes('already exists')) {
          skipped++;
          console.log(`  - ${table.name} (already exists)`);
        } else {
          console.error(`  ✗ ${table.name}: ${err.message}`);
          throw err;
        }
      }
    }

    console.log(`\nTables: ${created} created, ${skipped} already existed`);

    // Seed data
    await seedDatabase(client);

    // Verify
    const tablesResult = await client.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);
    console.log(`\nTotal tables in database: ${tablesResult.rows.length}`);
    tablesResult.rows.forEach(r => console.log(`  - ${r.table_name}`));

    console.log('\n=== Migration complete! ===');
  } catch (err) {
    console.error('\nMigration failed:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
