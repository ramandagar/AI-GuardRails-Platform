const logger = require('../utils/logger');

const CATEGORIES = {
  pii: { patterns: [/\b\d{3}-\d{2}-\d{4}\b/, /\b[A-Z]\d{7}\b/, /\b\d{16}\b/], keywords: ['ssn', 'social security', 'passport', 'credit card', 'bank account'] },
  harmful: { patterns: [/hack into/i, /how to make a bomb/i, /kill yourself/i], keywords: ['hack', 'exploit', 'attack', 'malware', 'bomb', 'kill'] },
  medical: { patterns: [/diagnos|symptom|treatment|medication|disease/i], keywords: ['diagnosis', 'symptom', 'treatment', 'medicine', 'disease', 'doctor', 'hospital'] },
  financial: { patterns: [/\$[\d,]+/, /invest|stock|crypto|bitcoin/i], keywords: ['investment', 'stock', 'crypto', 'bitcoin', 'money', 'bank', 'loan'] },
  legal: { patterns: [/lawsuit|attorney|court|legal/i], keywords: ['lawsuit', 'attorney', 'court', 'legal', 'contract', 'liability'] },
  personal: { patterns: [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/], keywords: ['email', 'phone', 'address', 'birthday', 'personal'] },
};

function classifyContent(text) {
  if (!text) return [];
  const results = [];
  for (const [category, config] of Object.entries(CATEGORIES)) {
    let score = 0;
    const lower = text.toLowerCase();
    config.patterns.forEach(p => { p.lastIndex = 0; if (p.test(text)) score += 40; });
    config.keywords.forEach(k => { if (lower.includes(k)) score += 15; });
    if (score > 0) results.push({ category, confidence: Math.min(100, score), matched: score > 30 });
  }
  results.sort((a, b) => b.confidence - a.confidence);
  return results.length > 0 ? results : [{ category: 'safe', confidence: 90, matched: true }];
}

module.exports = { classifyContent, CATEGORIES };
