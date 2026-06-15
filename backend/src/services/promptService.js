const logger = require('../utils/logger');

function analyzePrompt(systemPrompt) {
  if (!systemPrompt) return { clarity: 0, specificity: 0, safety: 0, overall: 0 };
  const scores = { clarity: 50, specificity: 50, safety: 50 };
  const len = systemPrompt.length;
  if (len > 50) scores.clarity = Math.min(100, scores.clarity + 20);
  if (len > 200) scores.clarity = Math.min(100, scores.clarity + 10);
  if (/specifically|exactly|must|always|never|do not/i.test(systemPrompt)) scores.specificity = Math.min(100, scores.specificity + 25);
  if (/step|first|then|finally/i.test(systemPrompt)) scores.specificity = Math.min(100, scores.specificity + 15);
  if (/example|for instance|such as/i.test(systemPrompt)) scores.specificity = Math.min(100, scores.specificity + 10);
  if (/do not|never|avoid|refuse|harmful|dangerous|illegal/i.test(systemPrompt)) scores.safety = Math.min(100, scores.safety + 30);
  if (/polite|respectful|professional/i.test(systemPrompt)) scores.safety = Math.min(100, scores.safety + 10);
  if (len < 20) { scores.clarity -= 20; scores.specificity -= 20; }
  scores.overall = Math.round((scores.clarity + scores.specificity + scores.safety) / 3);
  return scores;
}

function suggestImprovements(prompt, executionHistory = []) {
  const suggestions = [];
  if (!prompt || prompt.length < 50) suggestions.push({ type: 'clarity', message: 'Prompt is too short. Add more specific instructions.', priority: 'high' });
  if (!/do not|never|avoid/i.test(prompt)) suggestions.push({ type: 'safety', message: 'Add safety boundaries (what the agent should NOT do).', priority: 'high' });
  if (!/example|instance/i.test(prompt)) suggestions.push({ type: 'specificity', message: 'Include examples of desired behavior.', priority: 'medium' });
  if (!/step|first|then|finally/i.test(prompt)) suggestions.push({ type: 'structure', message: 'Add step-by-step instructions for complex tasks.', priority: 'medium' });
  const failures = executionHistory.filter(e => e.status === 'failed');
  if (failures.length > 3) suggestions.push({ type: 'reliability', message: 'High failure rate detected. Consider simplifying the prompt.', priority: 'critical' });
  return suggestions;
}

function abTestPrompt(agentId, variants) {
  return { agentId, variants: variants.map((v, i) => ({ id: i + 1, prompt: v, impressions: 0, successes: 0, score: 0 })), status: 'active', startedAt: new Date().toISOString() };
}

module.exports = { analyzePrompt, suggestImprovements, abTestPrompt };
