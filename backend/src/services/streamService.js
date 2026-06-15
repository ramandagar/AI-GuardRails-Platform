const { EventEmitter } = require('events');
const logger = require('../utils/logger');

const streams = new Map();
const STREAM_TTL_MS = 30 * 60 * 1000; // 30 minutes

// Periodic cleanup of stale streams to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [id, stream] of streams) {
    if (now - new Date(stream.createdAt).getTime() > STREAM_TTL_MS) {
      stream.removeAllListeners();
      streams.delete(id);
      logger.info(`Stream ${id} expired and cleaned up`);
    }
  }
}, 5 * 60 * 1000); // Check every 5 minutes

class StreamSession extends EventEmitter {
  constructor(sessionId) {
    super();
    this.sessionId = sessionId;
    this.tokens = [];
    this.toolCalls = [];
    this.createdAt = new Date().toISOString();
    this.completed = false;
  }
  addToken(token) { this.tokens.push(token); this.emit('token', token); }
  addToolCall(name, input) { const tc = { name, input, timestamp: new Date().toISOString() }; this.toolCalls.push(tc); this.emit('tool_call', tc); return tc; }
  addToolResult(name, output) { this.emit('tool_result', { name, output, timestamp: new Date().toISOString() }); }
  complete(output) { this.completed = true; this.emit('complete', { output, tokens: this.tokens.join('') }); }
  error(err) { this.emit('error', { message: err.message || String(err) }); }
  getFullOutput() { return this.tokens.join(''); }
}

function createStream(sessionId) {
  const session = new StreamSession(sessionId);
  streams.set(sessionId, session);
  logger.info(`Stream created: ${sessionId}`);
  return session;
}

function getStream(sessionId) { return streams.get(sessionId) || null; }
function destroyStream(sessionId) { const s = streams.get(sessionId); if (s) { s.removeAllListeners(); streams.delete(sessionId); } }
function getActiveStreams() { return Array.from(streams.keys()); }

module.exports = { createStream, getStream, destroyStream, getActiveStreams, StreamSession };
