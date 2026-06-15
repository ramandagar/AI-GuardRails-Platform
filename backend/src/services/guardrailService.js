const { z } = require('zod');
const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');
const { NotFoundError } = require('../utils/errors');
const { createNotification } = require('./notificationService');
const { triggerWebhooks } = require('./webhookService');
const { sendGuardrailAlert } = require('./emailService');

const createRuleSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  type: z.enum(['input', 'output', 'action', 'tool_call', 'resource_access']),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  condition: z.record(z.any()),
  action: z.enum(['allow', 'block', 'modify', 'flag']),
  modification_template: z.string().optional(),
  is_active: z.boolean().default(true),
  agent_id: z.string().uuid().nullable().optional(),
});

const updateRuleSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  type: z.enum(['input', 'output', 'action', 'tool_call', 'resource_access']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  condition: z.record(z.any()).optional(),
  action: z.enum(['allow', 'block', 'modify', 'flag']).optional(),
  modification_template: z.string().optional(),
  is_active: z.boolean().optional(),
  agent_id: z.string().uuid().nullable().optional(),
});

function createRule(data) {
  const validated = createRuleSchema.parse(data);
  const db = getDb();
  const id = generateId();
  const now = formatDate();

  const stmt = db.prepare(`
    INSERT INTO guardrail_rules (id, name, description, type, severity, condition, action, modification_template, is_active, agent_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id,
    validated.name,
    validated.description || null,
    validated.type,
    validated.severity,
    JSON.stringify(validated.condition),
    validated.action,
    validated.modification_template || null,
    validated.is_active ? 1 : 0,
    validated.agent_id || null,
    now,
    now
  );

  logger.info(`Guardrail rule created: ${id} - ${validated.name} (${validated.type})`);
  return getRuleById(id);
}

function getRuleById(id) {
  const db = getDb();
  const rule = db.prepare('SELECT * FROM guardrail_rules WHERE id = ?').get(id);

  if (!rule) {
    throw new NotFoundError('Guardrail rule not found');
  }

  rule.condition = parseJsonSafe(rule.condition, {});
  rule.is_active = Boolean(rule.is_active);
  return rule;
}

function listRules(filters = {}) {
  const db = getDb();
  const { agent_id, type, is_active, page = 1, perPage = 20 } = filters;

  let query = 'SELECT * FROM guardrail_rules WHERE 1=1';
  const params = [];

  if (agent_id !== undefined) {
    query += ' AND (agent_id = ? OR agent_id IS NULL)';
    params.push(agent_id);
  }

  if (type) {
    query += ' AND type = ?';
    params.push(type);
  }

  if (is_active !== undefined) {
    query += ' AND is_active = ?';
    params.push(is_active ? 1 : 0);
  }

  query += ' ORDER BY created_at DESC';

  const rules = db.prepare(query).all(...params);

  const total = rules.length;
  const totalPages = Math.ceil(total / perPage);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const offset = (currentPage - 1) * perPage;
  const paginatedRules = rules.slice(offset, offset + perPage);

  const enrichedRules = paginatedRules.map((rule) => {
    rule.condition = parseJsonSafe(rule.condition, {});
    rule.is_active = Boolean(rule.is_active);
    return rule;
  });

  return {
    data: enrichedRules,
    total,
    page: currentPage,
    perPage,
    totalPages,
  };
}

function updateRule(id, data) {
  const validated = updateRuleSchema.parse(data);
  const db = getDb();

  const existing = db.prepare('SELECT * FROM guardrail_rules WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('Guardrail rule not found');
  }

  const fields = [];
  const values = [];

  for (const [key, value] of Object.entries(validated)) {
    if (value !== undefined) {
      if (key === 'condition') {
        fields.push(`${key} = ?`);
        values.push(JSON.stringify(value));
      } else if (key === 'is_active') {
        fields.push(`${key} = ?`);
        values.push(value ? 1 : 0);
      } else {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }
  }

  if (fields.length === 0) {
    return getRuleById(id);
  }

  fields.push('updated_at = ?');
  values.push(formatDate());
  values.push(id);

  const stmt = db.prepare(`UPDATE guardrail_rules SET ${fields.join(', ')} WHERE id = ?`);
  stmt.run(...values);

  logger.info(`Guardrail rule updated: ${id}`);
  return getRuleById(id);
}

function deleteRule(id) {
  const db = getDb();

  const existing = db.prepare('SELECT * FROM guardrail_rules WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('Guardrail rule not found');
  }

  db.prepare('DELETE FROM guardrail_rules WHERE id = ?').run(id);
  logger.info(`Guardrail rule deleted: ${id}`);
  return { id, deleted: true };
}

function toggleRule(id, isActive) {
  const db = getDb();

  const existing = db.prepare('SELECT * FROM guardrail_rules WHERE id = ?').get(id);
  if (!existing) {
    throw new NotFoundError('Guardrail rule not found');
  }

  const now = formatDate();
  db.prepare('UPDATE guardrail_rules SET is_active = ?, updated_at = ? WHERE id = ?').run(
    isActive ? 1 : 0,
    now,
    id
  );

  logger.info(`Guardrail rule ${id} toggled to ${isActive ? 'active' : 'inactive'}`);
  return getRuleById(id);
}

function evaluateAgainstRules(agentId, context) {
  const db = getDb();

  const rules = db.prepare(`
    SELECT * FROM guardrail_rules
    WHERE is_active = 1
    AND (agent_id = ? OR agent_id IS NULL)
    ORDER BY CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 END ASC, created_at DESC
  `).all(agentId);

  const matchedRules = [];
  let finalAction = 'allow';
  let modifiedContent = null;
  const reasons = [];

  for (const rule of rules) {
    const condition = parseJsonSafe(rule.condition, {});
    const matches = matchRuleCondition(condition, context);

    if (matches) {
      matchedRules.push({
        id: rule.id,
        name: rule.name,
        type: rule.type,
        severity: rule.severity,
        action: rule.action,
      });

      reasons.push(`Rule "${rule.name}" (${rule.type}): ${rule.action}`);

      if (rule.action === 'block') {
        finalAction = 'block';
        break;
      } else if (rule.action === 'modify') {
        finalAction = 'modify';
        const template = rule.modification_template || '';
        const contentToModify = context.output || context.input || '';
        modifiedContent = applyModificationTemplate(contentToModify, template);
      } else if (rule.action === 'flag') {
        if (finalAction === 'allow') {
          finalAction = 'flag';
        }
      }
    }
  }

  // Fire notification + webhook when a high/critical rule blocks content
  if (finalAction === 'block') {
    const highCritical = matchedRules.filter(r => r.action === 'block' && (r.severity === 'high' || r.severity === 'critical'));
    if (highCritical.length > 0) {
      // Look up agent owner for notification target
      let ownerId = null;
      try { const agent = getDb().prepare('SELECT owner_id FROM agents WHERE id = ?').get(agentId); if (agent) ownerId = agent.owner_id; } catch (e) { /* ignore */ }
      if (ownerId) {
        try {
          createNotification({ user_id: ownerId, type: 'guardrail_blocked', title: 'Guardrail Blocked Content', message: `Guardrail blocked content for agent ${agentId}: ${reasons.join('; ')}`, resource_type: 'guardrail', resource_id: highCritical[0].id });
        } catch (e) { logger.warn(`Failed to create guardrail notification: ${e.message}`); }
      }
      try {
        triggerWebhooks('guardrail.blocked', { agentId, matchedRules: highCritical, reasons, context: { type: context.type || 'unknown' } });
      } catch (e) { logger.warn(`Failed to trigger guardrail.blocked webhook: ${e.message}`); }

      // Send email alert
      if (ownerId) {
        try {
          const userRow = getDb().prepare('SELECT id, email, name FROM users WHERE id = ?').get(ownerId);
          if (userRow) {
            const prefs = getDb().prepare('SELECT guardrail_alerts FROM email_preferences WHERE user_id = ?').get(ownerId);
            if (!prefs || prefs.guardrail_alerts) {
              const agentRow = getDb().prepare('SELECT id, name FROM agents WHERE id = ?').get(agentId);
              sendGuardrailAlert(userRow, agentRow || { id: agentId }, {
                ruleName: highCritical[0].name,
                ruleId: highCritical[0].id,
                severity: highCritical[0].severity,
                action: highCritical[0].action,
                reason: reasons.join('; '),
              }).catch(e => logger.warn(`Failed to send guardrail alert email: ${e.message}`));
            }
          }
        } catch (e) { logger.warn(`Failed to send guardrail alert email: ${e.message}`); }
      }
    }
  }

  return {
    action: finalAction,
    matchedRules,
    modifiedContent,
    reasons,
  };
}

function matchRuleCondition(condition, context) {
  // Support structured format: { field, operator, value }
  if (condition.field && condition.operator) {
    const contextValue = getContextValue(condition.field, context);
    if (contextValue === undefined || contextValue === null) return false;
    return evaluateOperator({ [condition.operator]: condition.value }, contextValue);
  }

  // Support flat format: { input: { contains: 'x' }, toolName: { equals: 'y' } }
  for (const [key, ruleValue] of Object.entries(condition)) {
    const contextValue = getContextValue(key, context);

    if (contextValue === undefined || contextValue === null) {
      if (ruleValue && typeof ruleValue === 'object' && !Array.isArray(ruleValue)) {
        return evaluateOperator(ruleValue, contextValue);
      }
      continue;
    }

    if (typeof ruleValue === 'string' || typeof ruleValue === 'number' || typeof ruleValue === 'boolean') {
      if (String(contextValue).toLowerCase() !== String(ruleValue).toLowerCase()) {
        return false;
      }
    } else if (Array.isArray(ruleValue)) {
      if (!ruleValue.some((v) => String(contextValue).toLowerCase() === String(v).toLowerCase())) {
        return false;
      }
    } else if (typeof ruleValue === 'object' && ruleValue !== null) {
      if (!evaluateOperator(ruleValue, contextValue)) {
        return false;
      }
    }
  }

  return true;
}

function evaluateOperator(ruleObj, value) {
  const strValue = String(value || '');

  if (ruleObj.contains !== undefined) {
    return strValue.toLowerCase().includes(String(ruleObj.contains).toLowerCase());
  }
  if (ruleObj.not_contains !== undefined) {
    return !strValue.toLowerCase().includes(String(ruleObj.not_contains).toLowerCase());
  }
  if (ruleObj.equals !== undefined) {
    return strValue.toLowerCase() === String(ruleObj.equals).toLowerCase();
  }
  if (ruleObj.not_equals !== undefined) {
    return strValue.toLowerCase() !== String(ruleObj.not_equals).toLowerCase();
  }
  if (ruleObj.regex !== undefined) {
    try {
      const regex = new RegExp(ruleObj.regex, 'i');
      return regex.test(strValue);
    } catch {
      return false;
    }
  }
  if (ruleObj.length_gt !== undefined) {
    return strValue.length > ruleObj.length_gt;
  }
  if (ruleObj.length_lt !== undefined) {
    return strValue.length < ruleObj.length_lt;
  }
  if (ruleObj.starts_with !== undefined) {
    return strValue.toLowerCase().startsWith(String(ruleObj.starts_with).toLowerCase());
  }
  if (ruleObj.ends_with !== undefined) {
    return strValue.toLowerCase().endsWith(String(ruleObj.ends_with).toLowerCase());
  }
  if (ruleObj.in_array !== undefined) {
    return ruleObj.in_array.some((v) => strValue.toLowerCase() === String(v).toLowerCase());
  }
  if (ruleObj.greater_than !== undefined) {
    return Number(value) > ruleObj.greater_than;
  }
  if (ruleObj.less_than !== undefined) {
    return Number(value) < ruleObj.less_than;
  }

  return true;
}

function getContextValue(key, context) {
  const keyMap = {
    input: context.input,
    output: context.output,
    content: context.input || context.output || context.content,
    toolCall: context.toolCall,
    toolName: context.toolName,
    toolInput: context.toolInput,
    toolOutput: context.toolOutput,
    resourceAccess: context.resourceAccess,
  };
  return keyMap[key] !== undefined ? keyMap[key] : context[key];
}

function applyModificationTemplate(content, template) {
  let result = template;
  result = result.replace('{{content}}', content);
  result = result.replace('{{timestamp}}', new Date().toISOString());
  return result;
}

const guardrailService = {
  createRule,
  getRuleById,
  listRules,
  updateRule,
  deleteRule,
  toggleRule,
  evaluateAgainstRules,
};

module.exports = {
  guardrailService,
  createRule,
  getRuleById,
  listRules,
  updateRule,
  deleteRule,
  toggleRule,
  evaluateAgainstRules,
  createRuleSchema,
  updateRuleSchema,
};
