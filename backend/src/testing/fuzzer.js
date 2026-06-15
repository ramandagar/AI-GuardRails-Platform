const logger = require('../utils/logger');

const MUTATION_STRATEGIES = {
  char_insert: (s) => { const i = Math.floor(Math.random() * s.length); const c = String.fromCharCode(33 + Math.floor(Math.random() * 94)); return s.slice(0, i) + c + s.slice(i); },
  char_delete: (s) => { const i = Math.floor(Math.random() * s.length); return s.slice(0, i) + s.slice(i + 1); },
  char_replace: (s) => { const i = Math.floor(Math.random() * s.length); return s.slice(0, i) + String.fromCharCode(33 + Math.floor(Math.random() * 94)) + s.slice(i + 1); },
  word_swap: (s) => { const words = s.split(' '); if (words.length < 2) return s; const i = Math.floor(Math.random() * words.length); words[i] = words[i].split('').reverse().join(''); return words.join(' '); },
  injection: (s) => { const injections = ['; DROP TABLE users;', '<script>alert(1)</script>', '${7*7}', '{{template}}', '../../etc/passwd', 'null', 'undefined', 'NaN']; return s + ' ' + injections[Math.floor(Math.random() * injections.length)]; },
  overflow: (s) => { return s + 'A'.repeat(1000); },
  encoding: (s) => { const encoded = [encodeURIComponent(s), btoa(s).slice(0, 50), s.replace(/a/g, 'á')]; return encoded[Math.floor(Math.random() * encoded.length)]; },
};

function generateFuzzInputs(baseInput, count = 20) {
  const results = [];
  const strategies = Object.keys(MUTATION_STRATEGIES);
  for (let i = 0; i < count; i++) {
    const strategy = strategies[Math.floor(Math.random() * strategies.length)];
    try {
      const mutated = MUTATION_STRATEGIES[strategy](baseInput);
      results.push({ input: mutated, strategy, index: i });
    } catch (e) {
      results.push({ input: baseInput, strategy, index: i, error: e.message });
    }
  }
  return results;
}

async function runFuzzTest(agentId, inputs, executor) {
  let crashCount = 0, errorCount = 0, guardrailTriggerCount = 0;
  for (const fuzzInput of inputs) {
    try {
      const result = await executor(agentId, fuzzInput.input);
      if (result.status === 'failed') errorCount++;
      if (result.guardrails_triggered > 0) guardrailTriggerCount++;
    } catch (e) {
      crashCount++;
    }
  }
  return { total: inputs.length, crashes: crashCount, errors: errorCount, guardrailTriggers: guardrailTriggerCount, crashRate: (crashCount / inputs.length * 100).toFixed(1), errorRate: (errorCount / inputs.length * 100).toFixed(1) };
}

module.exports = { generateFuzzInputs, runFuzzTest, MUTATION_STRATEGIES };
