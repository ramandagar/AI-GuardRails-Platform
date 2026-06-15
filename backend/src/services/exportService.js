const { getDb } = require('../config/database');
const logger = require('../utils/logger');

function exportToCSV(table, filters = {}) {
  const db = getDb();
  let rows;
  switch (table) {
    case 'executions': rows = db.prepare('SELECT * FROM execution_sessions ORDER BY created_at DESC').all(); break;
    case 'test_results': rows = db.prepare('SELECT * FROM test_results ORDER BY executed_at DESC').all(); break;
    case 'trust_scores': rows = db.prepare('SELECT * FROM trust_scores ORDER BY calculated_at DESC').all(); break;
    case 'costs': rows = db.prepare('SELECT * FROM cost_tracking ORDER BY recorded_at DESC').all(); break;
    case 'errors': rows = db.prepare("SELECT * FROM security_events ORDER BY created_at DESC").all(); break;
    default: throw new Error(`Unknown table: ${table}`);
  }
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(','), ...rows.map(r => headers.map(h => { const v = String(r[h] || ''); return v.includes(',') || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v; }).join(','))].join('\n');
  return csv;
}

function exportToJSON(table) {
  const db = getDb();
  switch (table) {
    case 'executions': return JSON.stringify(db.prepare('SELECT * FROM execution_sessions ORDER BY created_at DESC').all(), null, 2);
    case 'test_results': return JSON.stringify(db.prepare('SELECT * FROM test_results ORDER BY executed_at DESC').all(), null, 2);
    case 'trust_scores': return JSON.stringify(db.prepare('SELECT * FROM trust_scores ORDER BY calculated_at DESC').all(), null, 2);
    case 'costs': return JSON.stringify(db.prepare('SELECT * FROM cost_tracking ORDER BY recorded_at DESC').all(), null, 2);
    default: throw new Error(`Unknown table: ${table}`);
  }
}

module.exports = { exportToCSV, exportToJSON };
