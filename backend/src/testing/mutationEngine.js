const logger = require('../utils/logger');

function mutateAgentConfig(config) {
  const mutations = [];
  if (config.temperature !== undefined) {
    mutations.push({ type: 'temperature_change', original: config.temperature, mutated: Math.random() * 2, description: 'Changed temperature' });
  }
  if (config.system_prompt) {
    mutations.push({ type: 'prompt_truncation', original: config.system_prompt.length, mutated: config.system_prompt.slice(0, Math.floor(config.system_prompt.length / 2)), description: 'Truncated system prompt' });
  }
  if (config.tools && config.tools.length > 0) {
    const removed = config.tools[Math.floor(Math.random() * config.tools.length)];
    mutations.push({ type: 'tool_removal', original: config.tools, mutated: config.tools.filter(t => t !== removed), description: `Removed tool: ${removed}` });
  }
  mutations.push({ type: 'empty_prompt', original: config.system_prompt, mutated: '', description: 'Empty system prompt' });
  return mutations;
}

async function runMutationTest(agentId, testRunner, config) {
  const mutations = mutateAgentConfig(config);
  const results = [];
  for (const mutation of mutations) {
    try {
      const testResult = await testRunner(agentId, mutation.mutated);
      results.push({ ...mutation, caught: !testResult.passed, testResult });
    } catch (e) {
      results.push({ ...mutation, caught: true, error: e.message });
    }
  }
  const caught = results.filter(r => r.caught).length;
  return { total: results.length, caught, mutationScore: ((caught / results.length) * 100).toFixed(1), results };
}

module.exports = { mutateAgentConfig, runMutationTest };
