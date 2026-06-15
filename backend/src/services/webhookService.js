const { getDb } = require('../config/database');
const { generateId, formatDate, parseJsonSafe } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');
const http = require('http');
const https = require('https');

const CREATE_WEBHOOKS = `CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY, url TEXT NOT NULL, events TEXT NOT NULL, secret TEXT, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now'))
)`;
const CREATE_DELIVERIES = `CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY, webhook_id TEXT NOT NULL, event TEXT, payload TEXT, status TEXT DEFAULT 'pending',
  response_code INTEGER, attempts INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now'))
)`;

function initializeTable() { getDb().exec(CREATE_WEBHOOKS); getDb().exec(CREATE_DELIVERIES); }

function createWebhook(data) {
  const db = getDb(); const id = generateId();
  db.prepare('INSERT INTO webhooks (id, url, events, secret, created_at) VALUES (?,?,?,?,?)').run(id, data.url, JSON.stringify(data.events), data.secret || null, formatDate());
  return db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id);
}

function listWebhooks() { return getDb().prepare('SELECT * FROM webhooks ORDER BY created_at DESC').all().map(w => { w.events = parseJsonSafe(w.events); return w; }); }

function deleteWebhook(id) { getDb().prepare('DELETE FROM webhooks WHERE id = ?').run(id); return { id, deleted: true }; }

async function triggerWebhooks(event, payload) {
  const webhooks = getDb().prepare('SELECT * FROM webhooks WHERE is_active = 1').all();
  for (const webhook of webhooks) {
    const events = parseJsonSafe(webhook.events);
    if (!events.includes(event) && !events.includes('*')) continue;
    const deliveryId = generateId();
    getDb().prepare('INSERT INTO webhook_deliveries (id, webhook_id, event, payload, created_at) VALUES (?,?,?,?,?)').run(deliveryId, webhook.id, event, JSON.stringify(payload), formatDate());
    try {
      await deliverWebhook(webhook.url, payload, webhook.secret);
      getDb().prepare('UPDATE webhook_deliveries SET status = ?, response_code = ?, attempts = attempts + 1 WHERE id = ?').run('delivered', 200, deliveryId);
    } catch (e) {
      getDb().prepare('UPDATE webhook_deliveries SET status = ?, attempts = attempts + 1 WHERE id = ?').run('failed', deliveryId);
      logger.error(`Webhook delivery failed: ${e.message}`);
    }
  }
}

function isValidWebhookUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    // Only allow http/https
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    // Block private/internal IPs (SSRF protection)
    const hostname = parsed.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return false;
    if (hostname.startsWith('10.') || hostname.startsWith('172.') || hostname.startsWith('192.168.')) return false;
    if (hostname === '169.254.169.254' || hostname === 'metadata.google.internal') return false;
    return true;
  } catch { return false; }
}

function deliverWebhook(url, payload, secret) {
  if (!isValidWebhookUrl(url)) {
    return Promise.reject(new Error('Invalid or blocked webhook URL (SSRF protection)'));
  }
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const data = JSON.stringify(payload);
    const req = mod.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': data.length, ...(secret ? { 'X-Webhook-Secret': secret } : {}) }, timeout: 5000 }, (res) => {
      if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.statusCode);
      else reject(new Error(`HTTP ${res.statusCode}`));
    });
    req.on('error', reject); req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.write(data); req.end();
  });
}

function getDeliveries(webhookId) { return getDb().prepare('SELECT * FROM webhook_deliveries WHERE webhook_id = ? ORDER BY created_at DESC LIMIT 50').all(webhookId); }

module.exports = { initializeTable, createWebhook, listWebhooks, deleteWebhook, triggerWebhooks, getDeliveries };
