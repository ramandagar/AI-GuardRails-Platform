const logger = require('../utils/logger');

class ToolChainExecutor {
  constructor(toolExecutor) {
    this.toolExecutor = toolExecutor;
  }

  async executeChain(steps) {
    const results = {};
    const errors = {};
    const order = this._resolveOrder(steps);

    for (const step of order) {
      const input = this._resolveInput(step.input, results);
      try {
        logger.info(`ToolChain: executing ${step.tool}`);
        results[step.id] = await this.toolExecutor(step.tool, input);
      } catch (err) {
        logger.error(`ToolChain: error in ${step.tool}: ${err.message}`);
        errors[step.id] = err.message;
        if (step.onError === 'abort') break;
        if (step.onError === 'retry' && !step._retried) {
          step._retried = true;
          order.splice(order.indexOf(step) + 1, 0, step);
        }
      }
    }
    return { results, errors, completed: Object.keys(results).length, failed: Object.keys(errors).length };
  }

  _resolveOrder(steps) {
    const ordered = [];
    const visited = new Set();
    const visit = (step) => {
      if (visited.has(step.id)) return;
      visited.add(step.id);
      if (step.dependsOn) {
        for (const depId of step.dependsOn) {
          const dep = steps.find(s => s.id === depId);
          if (dep) visit(dep);
        }
      }
      ordered.push(step);
    };
    steps.forEach(visit);
    return ordered;
  }

  _resolveInput(input, results) {
    if (typeof input !== 'object' || !input) return input;
    const resolved = {};
    for (const [key, value] of Object.entries(input)) {
      if (typeof value === 'string' && value.startsWith('$result.')) {
        const ref = value.slice(8).split('.');
        resolved[key] = ref.reduce((o, k) => o?.[k], results);
      } else {
        resolved[key] = value;
      }
    }
    return resolved;
  }
}

module.exports = { ToolChainExecutor };
