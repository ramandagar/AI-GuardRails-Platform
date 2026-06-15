/**
 * WebSocket Service
 * 
 * Manages WebSocket connections for real-time monitoring dashboard.
 * Clients subscribe to event channels and receive live broadcasts.
 * Includes heartbeat/ping for connection health and channel-based routing.
 */

const WebSocket = require('ws');
const logger = require('../utils/logger');
const { monitoringService } = require('./monitoringService');

// Heartbeat interval (30 seconds)
const HEARTBEAT_INTERVAL = 30000;

// Connected clients: Map<ws, clientInfo>
const clients = new Map();

let wss = null;

/**
 * Set up the WebSocket server attached to the existing HTTP server.
 * @param {http.Server} server - The Express HTTP server instance
 * @returns {WebSocket.Server} The WebSocket server instance
 */
function setupWebSocket(server) {
  wss = new WebSocket.Server({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const clientId = `client_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const clientInfo = {
      id: clientId,
      connectedAt: new Date().toISOString(),
      subscriptions: new Set(['all']), // Default: subscribe to all events
      isAlive: true,
      ip: req.socket.remoteAddress,
    };

    clients.set(ws, clientInfo);
    logger.info(`WebSocket client connected: ${clientId} (total: ${clients.size})`);

    // Send welcome message with client ID
    sendToClient(ws, {
      type: 'connected',
      clientId,
      message: 'Connected to AI Guardrails monitoring stream',
      timestamp: new Date().toISOString(),
    });

    // Handle incoming messages (subscriptions, etc.)
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        handleMessage(ws, msg);
      } catch (err) {
        sendToClient(ws, {
          type: 'error',
          message: 'Invalid JSON message',
          timestamp: new Date().toISOString(),
        });
      }
    });

    // Handle pong (heartbeat response)
    ws.on('pong', () => {
      const info = clients.get(ws);
      if (info) info.isAlive = true;
    });

    // Handle disconnect
    ws.on('close', () => {
      const info = clients.get(ws);
      clients.delete(ws);
      logger.info(`WebSocket client disconnected: ${info?.id || 'unknown'} (total: ${clients.size})`);
    });

    // Handle errors
    ws.on('error', (err) => {
      logger.error(`WebSocket error for ${clients.get(ws)?.id}:`, err.message);
      clients.delete(ws);
    });
  });

  // Set up heartbeat ping interval
  const heartbeatTimer = setInterval(() => {
    wss.clients.forEach((ws) => {
      const info = clients.get(ws);
      if (!info || !info.isAlive) {
        // Client didn't respond to last ping - terminate
        clients.delete(ws);
        ws.terminate();
        return;
      }
      info.isAlive = false;
      ws.ping();
    });
  }, HEARTBEAT_INTERVAL);

  wss.on('close', () => {
    clearInterval(heartbeatTimer);
  });

  // Hook into the monitoring service to broadcast events
  monitoringService.on('event', (event) => {
    broadcast(event);
  });

  logger.info('WebSocket server initialized on /ws');
  return wss;
}

/**
 * Handle incoming WebSocket messages from clients.
 * @param {WebSocket} ws
 * @param {object} msg - Parsed message
 */
function handleMessage(ws, msg) {
  const info = clients.get(ws);
  if (!info) return;

  switch (msg.type) {
    case 'subscribe': {
      // Subscribe to specified channels
      const channels = msg.channels || [];
      for (const ch of channels) {
        info.subscriptions.add(ch);
      }
      sendToClient(ws, {
        type: 'subscribed',
        channels: Array.from(info.subscriptions),
        timestamp: new Date().toISOString(),
      });
      break;
    }

    case 'unsubscribe': {
      // Unsubscribe from specified channels
      const channels = msg.channels || [];
      for (const ch of channels) {
        if (ch !== 'all') {
          // Don't allow unsubscribing from 'all' as it's the default
          info.subscriptions.delete(ch);
        }
      }
      sendToClient(ws, {
        type: 'unsubscribed',
        channels: Array.from(info.subscriptions),
        timestamp: new Date().toISOString(),
      });
      break;
    }

    case 'ping': {
      sendToClient(ws, {
        type: 'pong',
        timestamp: new Date().toISOString(),
      });
      break;
    }

    case 'get_status': {
      sendToClient(ws, {
        type: 'status',
        clientId: info.id,
        connectedAt: info.connectedAt,
        subscriptions: Array.from(info.subscriptions),
        totalClients: clients.size,
        timestamp: new Date().toISOString(),
      });
      break;
    }

    default:
      sendToClient(ws, {
        type: 'error',
        message: `Unknown message type: ${msg.type}`,
        timestamp: new Date().toISOString(),
      });
  }
}

/**
 * Broadcast an event to all connected clients based on their subscriptions.
 * @param {object} event - The event to broadcast
 */
function broadcast(event) {
  const payload = JSON.stringify({
    type: 'event',
    data: event,
  });

  clients.forEach((info, ws) => {
    if (ws.readyState !== WebSocket.OPEN) return;

    // Check if client is subscribed to this event
    const { subscriptions } = info;

    // Always send if subscribed to 'all'
    if (subscriptions.has('all')) {
      ws.send(payload);
      return;
    }

    // Check event-type channel (e.g., 'guardrails', 'errors')
    if (subscriptions.has(event.type)) {
      ws.send(payload);
      return;
    }

    // Check agent-specific channel (e.g., 'agent:abc123')
    if (event.agentId && subscriptions.has(`agent:${event.agentId}`)) {
      ws.send(payload);
      return;
    }
  });
}

/**
 * Send a JSON message to a single client.
 * @param {WebSocket} ws
 * @param {object} data
 */
function sendToClient(ws, data) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

/**
 * Get the count of currently connected WebSocket clients.
 * @returns {number}
 */
function getClientCount() {
  return clients.size;
}

/**
 * Get the WebSocket server instance.
 * @returns {WebSocket.Server|null}
 */
function getWSS() {
  return wss;
}

module.exports = {
  setupWebSocket,
  broadcast,
  getClientCount,
  getWSS,
};
