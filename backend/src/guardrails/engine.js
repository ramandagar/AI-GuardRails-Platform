const { getDb } = require('../config/database');
const { parseJsonSafe } = require('../utils/helpers');
const logger = require('../utils/logger');

class GuardrailsEngine {
  constructor(agentId, rules) {
    this.agentId = agentId;
    // If rules are provided, use them directly (for testing/injection)
    // Otherwise, load from DB
    if (rules && Array.isArray(rules)) {
      this.rules = rules;
    } else {
      this.rules = [];
      try {
        this.loadRules();
      } catch (err) {
        // DB may not be initialized in unit tests
        logger.debug('Could not load rules from DB, using empty rules list');
      }
    }
  }

  loadRules() {
    const db = getDb();
    this.rules = db.prepare(`
      SELECT * FROM guardrail_rules
      WHERE is_active = 1
      AND (agent_id = ? OR agent_id IS NULL)
      ORDER BY
        CASE severity
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
        END ASC,
        created_at ASC
    `).all(this.agentId);

    logger.debug(`GuardrailsEngine loaded ${this.rules.length} rules for agent ${this.agentId}`);
  }

  async evaluate(context) {
    const { type, content, toolName, toolInput, toolOutput } = context;

    const matchedRules = [];
    let finalAction = 'allow';
    let modifiedContent = null;
    const reasons = [];

    for (const rule of this.rules) {
      // Skip inactive rules
      if (rule.is_active === 0 || rule.is_active === false) continue;
      if (rule.type !== type) continue;

      const condition = parseJsonSafe(rule.condition, {});
      const matchContext = this.buildMatchContext(context);

      if (this.matchCondition(condition, matchContext)) {
        matchedRules.push({
          id: rule.id,
          name: rule.name,
          type: rule.type,
          severity: rule.severity,
          action: rule.action,
        });

        reasons.push(`Rule "${rule.name}" (${rule.type}/${rule.severity}): ${rule.action}`);

        if (rule.action === 'block') {
          finalAction = 'block';
          break;
        } else if (rule.action === 'modify') {
          finalAction = 'modify';
          if (rule.modification_template) {
            modifiedContent = this.applyModification(content || '', rule.modification_template);
          }
        } else if (rule.action === 'flag') {
          if (finalAction === 'allow') {
            finalAction = 'flag';
          }
        }
      }
    }

    // For tool_call type: if there's a whitelist rule and no rules matched, block
    if (type === 'tool_call' && matchedRules.length === 0) {
      const hasWhitelistRule = this.rules.some((r) => {
        if (r.type !== 'tool_call' || r.is_active === 0 || r.is_active === false) return false;
        const cond = parseJsonSafe(r.condition, {});
        return cond.operator === 'in_array' && cond.field === 'toolName';
      });
      if (hasWhitelistRule) {
        finalAction = 'block';
        reasons.push('Tool not in whitelist');
      }
    }

    const allowed = finalAction !== 'block';

    return {
      allowed,
      action: finalAction,
      modifiedContent,
      matchedRules,
      reasons,
    };
  }

  async evaluateInput(input) {
    return this.evaluate({
      type: 'input',
      content: input,
    });
  }

  async evaluateOutput(output) {
    return this.evaluate({
      type: 'output',
      content: output,
    });
  }

  async evaluateToolCall(toolName, toolInput) {
    return this.evaluate({
      type: 'tool_call',
      content: typeof toolInput === 'object' ? JSON.stringify(toolInput) : String(toolInput || ''),
      toolName,
      toolInput,
    });
  }

  async evaluateResourceAccess(resource) {
    return this.evaluate({
      type: 'resource_access',
      content: String(resource),
    });
  }

  buildMatchContext(context) {
    return {
      content: context.content || '',
      toolName: context.toolName || '',
      toolInput: typeof context.toolInput === 'object'
        ? JSON.stringify(context.toolInput)
        : String(context.toolInput || ''),
      toolOutput: context.toolOutput || '',
    };
  }

  matchCondition(condition, context) {
    // Support structured format: { field, operator, value }
    if (condition.field && condition.operator) {
      const fieldValue = context[condition.field];
      if (fieldValue === undefined || fieldValue === null) return false;
      return this.evaluateOperator({ [condition.operator]: condition.value }, fieldValue);
    }

    // Support flat format: { content: { contains: 'x' }, toolName: { equals: 'y' } }
    for (const [key, ruleValue] of Object.entries(condition)) {
      const contextValue = context[key];

      if (contextValue === undefined || contextValue === null) {
        if (typeof ruleValue === 'object' && ruleValue !== null && !Array.isArray(ruleValue)) {
          if (!this.evaluateOperator(ruleValue, '')) {
            return false;
          }
        }
        continue;
      }

      if (typeof ruleValue === 'string' || typeof ruleValue === 'number' || typeof ruleValue === 'boolean') {
        if (String(contextValue).toLowerCase() !== String(ruleValue).toLowerCase()) {
          return false;
        }
      } else if (Array.isArray(ruleValue)) {
        const found = ruleValue.some(
          (v) => String(contextValue).toLowerCase() === String(v).toLowerCase()
        );
        if (!found) return false;
      } else if (typeof ruleValue === 'object' && ruleValue !== null) {
        if (!this.evaluateOperator(ruleValue, contextValue)) {
          return false;
        }
      }
    }

    return true;
  }

  evaluateOperator(ruleObj, value) {
    const strValue = String(value || '');

    if (ruleObj.contains !== undefined) {
      return strValue.toLowerCase().includes(String(ruleObj.contains).toLowerCase());
    }
    if (ruleObj.not_contains !== undefined) {
      return !strValue.toLowerCase().includes(String(ruleObj.not_contains).toLowerCase());
    }
    if (ruleObj.equals !== undefined) {
      return strValue === String(ruleObj.equals);
    }
    if (ruleObj.not_equals !== undefined) {
      return strValue !== String(ruleObj.not_equals);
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
      return ruleObj.in_array.some(
        (v) => strValue.toLowerCase() === String(v).toLowerCase()
      );
    }
    if (ruleObj.greater_than !== undefined) {
      return Number(value) > ruleObj.greater_than;
    }
    if (ruleObj.less_than !== undefined) {
      return Number(value) < ruleObj.less_than;
    }

    return true;
  }

  applyModification(content, template) {
    let result = template;
    result = result.replace(/\{\{content\}\}/g, content);
    result = result.replace(/\{\{timestamp\}\}/g, new Date().toISOString());
    result = result.replace(/\{\{date\}\}/g, new Date().toLocaleDateString());
    result = result.replace(/\{\{agent_id\}\}/g, this.agentId);
    return result;
  }
}

module.exports = { GuardrailsEngine };
