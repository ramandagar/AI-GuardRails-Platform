/**
 * Monitoring Routes
 * 
 * REST API endpoints for the real-time monitoring dashboard.
 * Provides access to events, active sessions, and platform stats.
 */

const express = require('express');
const router = express.Router();
const { monitoringService } = require('../services/monitoringService');
const { getClientCount } = require('../services/websocketService');

/**
 * GET /api/monitoring/events
 * Retrieve recent monitoring events with optional filtering.
 * Query params: limit (default 50), type, agentId, since (ISO timestamp)
 */
router.get('/events', (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 500);
    const filters = {};
    if (req.query.type) filters.type = req.query.type;
    if (req.query.agentId) filters.agentId = req.query.agentId;
    if (req.query.since) filters.since = req.query.since;

    const events = monitoringService.getRecentEvents(limit, filters);
    res.json({
      data: events,
      total: events.length,
      filters,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/monitoring/active
 * Get currently active agents and WebSocket client count.
 */
router.get('/active', (req, res, next) => {
  try {
    const activeSessions = monitoringService.getActiveSessions();
    res.json({
      data: {
        activeSessions,
        activeAgentCount: activeSessions.length,
        wsClients: getClientCount(),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/monitoring/stats
 * Get real-time platform statistics.
 */
router.get('/stats', (req, res, next) => {
  try {
    const stats = monitoringService.getStats();
    res.json({
      data: {
        ...stats,
        wsClients: getClientCount(),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/monitoring/agent/:id
 * Get live status of a specific agent.
 */
router.get('/agent/:id', (req, res, next) => {
  try {
    const status = monitoringService.getAgentLiveStatus(req.params.id);
    if (!status) {
      return res.status(404).json({ error: 'Agent not found in monitoring' });
    }
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
