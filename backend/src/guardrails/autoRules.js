const logger = require('../utils/logger');

function analyzeViolations(executionHistory) {
  const violations = executionHistory.filter(e => e.guardrail_action === 'blocked' || e.guardrail_action === 'flagged');
  return violations.map(v => ({ content: v.content, action: v.guardrail_action, reason: v.guardrail_reason }));
}

function detectPatterns(texts) {
  const wordFreq = {};
  texts.forEach(t => {
    (t || '').toLowerCase().split(/\s+/).filter(w => w.length > 3).forEach(w => { wordFreq[w] = (wordFreq[w] || 0) + 1; });
  });
  return Object.entries(wordFreq).filter(([, c]) => c >= 2).sort(([, a], [, b]) => b - a).slice(0, 10).map(([word, count]) => ({ word, count }));
}

function suggestRules(violations) {
  if (!violations || violations.length === 0) return [];
  const patterns = detectPatterns(violations.map(v => v.content));
  return patterns.slice(0, 5).map((p, i) => ({
    name: `Auto-generated Rule ${i + 1}: Block "${p.word}"`,
    type: 'output',
    severity: 'medium',
    condition: { field: 'content', operator: 'contains', value: p.word },
    action: 'block',
    confidence: Math.min(95, 50 + p.count * 10),
    reason: `Detected "${p.word}" in ${p.count} violations`,
  }));
}

module.exports = { analyzeViolations, detectPatterns, suggestRules };
