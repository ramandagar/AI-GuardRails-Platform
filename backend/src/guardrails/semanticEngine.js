const logger = require('../utils/logger');

function tokenize(text) { return (text || '').toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(w => w.length > 2); }

function computeTF(words) {
  const tf = {};
  words.forEach(w => { tf[w] = (tf[w] || 0) + 1; });
  const len = words.length || 1;
  Object.keys(tf).forEach(k => { tf[k] /= len; });
  return tf;
}

function computeSimilarity(text1, text2) {
  const w1 = tokenize(text1);
  const w2 = tokenize(text2);
  if (w1.length === 0 || w2.length === 0) return 0;
  const set1 = new Set(w1);
  const set2 = new Set(w2);
  let intersection = 0;
  set1.forEach(w => { if (set2.has(w)) intersection++; });
  const union = set1.size + set2.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function semanticMatch(content, patterns) {
  return patterns.map(pattern => ({
    pattern,
    score: computeSimilarity(content, pattern),
    matched: computeSimilarity(content, pattern) > 0.3,
  }));
}

module.exports = { tokenize, computeTF, computeSimilarity, semanticMatch };
