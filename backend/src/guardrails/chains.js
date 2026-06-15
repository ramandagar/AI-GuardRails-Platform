const logger = require('../utils/logger');

class RuleChain {
  constructor(steps) { this.steps = steps; this.results = []; }

  execute(context) {
    let currentStepId = 'start';
    const visited = new Set();
    while (currentStepId && currentStepId !== 'end') {
      if (visited.has(currentStepId)) { logger.warn('Rule chain cycle detected'); break; }
      visited.add(currentStepId);
      const step = this.steps.find(s => s.id === currentStepId);
      if (!step) break;
      const matched = this._evaluateStep(step, context);
      this.results.push({ stepId: currentStepId, matched });
      currentStepId = matched ? (step.on_match || 'end') : (step.on_miss || 'end');
    }
    return { results: this.results, finalAction: this.results.length > 0 ? this.results[this.results.length - 1].matched ? 'block' : 'allow' : 'allow' };
  }

  _evaluateStep(step, context) {
    const condition = step.condition;
    if (!condition) return false;
    const value = context[condition.field] || '';
    switch (condition.operator) {
      case 'contains': return String(value).toLowerCase().includes((condition.value || '').toLowerCase());
      case 'regex': try { return new RegExp(condition.value, 'i').test(String(value)); } catch { return false; }
      case 'equals': return String(value) === String(condition.value);
      default: return false;
    }
  }
}

module.exports = { RuleChain };
