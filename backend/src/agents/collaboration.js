const logger = require('../utils/logger');

class CollaborationOrchestrator {
  constructor(agents = {}) {
    this.agents = agents;
    this.sharedContext = {};
  }

  defineWorkflow(steps) {
    this.steps = steps;
    return this;
  }

  async executeWorkflow(input) {
    let currentInput = input;
    const results = [];

    for (const step of this.steps) {
      const agent = this.agents[step.agentId];
      if (!agent) {
        logger.error(`Agent not found: ${step.agentId}`);
        results.push({ step: step.id, error: 'Agent not found', status: 'failed' });
        if (step.required) break;
        continue;
      }

      const stepInput = step.transformInput ? step.transformInput(currentInput, this.sharedContext) : currentInput;

      try {
        const output = { content: `Workflow step ${step.id} processed by ${agent.name || step.agentId}`, status: 'completed' };
        if (step.updateContext) {
          this.sharedContext = { ...this.sharedContext, ...step.updateContext(output) };
        }
        currentInput = step.transformOutput ? step.transformOutput(output) : output;
        results.push({ step: step.id, status: 'completed', output });
      } catch (err) {
        results.push({ step: step.id, status: 'failed', error: err.message });
        if (step.required) break;
      }
    }

    return { results, finalOutput: currentInput, context: this.sharedContext };
  }

  addAgent(agentId, agent) {
    this.agents[agentId] = agent;
    return this;
  }

  getSharedContext() { return this.sharedContext; }
  resetContext() { this.sharedContext = {}; return this; }
}

module.exports = { CollaborationOrchestrator };
