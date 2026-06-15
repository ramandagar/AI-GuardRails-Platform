/**
 * Monitoring Service
 * 
 * Central real-time event bus for the AI Guardrails Platform.
 * Tracks all agent executions, guardrail triggers, errors, and LLM calls.
 * Publishes events for WebSocket broadcast and stores recent history.
 */

const EventEmitter = require('events');

// Maximum number of events to retain in memory
const MAX_EVENTS = 1000;

// Supported event types
const EVENT_TYPES = [
  'execution_start',
  'execution_step',
  'execution_complete',
  'guardrail_trigger',
  'guardrail_block',
  'error',
  'llm_call',
];

class MonitoringService extends EventEmitter {
  constructor() {
    super();
    // Circular buffer of recent events (newest first)
    this._events = [];
    // Active sessions: Map<agentId, sessionInfo>
    this._activeSessions = new Map();
    // Event counters for stats (rolling window of 1 minute)
    this._eventCounts = new Map(); // Map<eventType, count>
    this._minuteWindow = [];
    // Set max listeners high for multiple WebSocket clients
    this.setMaxListeners(200);
  }

  /**
   * Publish an event to the monitoring bus.
   * @param {string} type - Event type (must be one of EVENT_TYPES)
   * @param {object} data - Event payload
   * @returns {object} The published event
   */
  publishEvent(type, data = {}) {
    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      type,
      timestamp: new Date().toISOString(),
      ...data,
    };

    // Prepend to events buffer
    this._events.unshift(event);

    // Trim to max size
    if (this._events.length > MAX_EVENTS) {
      this._events.length = MAX_EVENTS;
    }

    // Track minute-window counts
    const now = Date.now();
    this._minuteWindow.push(now);
    this._eventCounts.set(type, (this._eventCounts.get(type) || 0) + 1);

    // Clean stale entries (> 60s)
    this._cleanMinuteWindow();

    // Update active sessions based on event type
    this._updateActiveSessions(event);

    // Emit for listeners (WebSocket broadcast hook, etc.)
    this.emit('event', event);
    this.emit(`event:${type}`, event);

    // If event has an agentId, also emit on agent-specific channel
    if (data.agentId) {
      this.emit(`agent:${data.agentId}`, event);
    }

    return event;
  }

  /**
   * Get recent events with optional filtering.
   * @param {number} limit - Max events to return (default 50)
   * @param {object} filters - { type, agentId, since (ISO string) }
   * @returns {object[]} Filtered events
   */
  getRecentEvents(limit = 50, filters = {}) {
    let results = this._events;

    if (filters.type) {
      results = results.filter((e) => e.type === filters.type);
    }
    if (filters.agentId) {
      results = results.filter((e) => e.agentId === filters.agentId);
    }
    if (filters.since) {
      const since = new Date(filters.since).getTime();
      results = results.filter((e) => new Date(e.timestamp).getTime() >= since);
    }

    return results.slice(0, limit);
  }

  /**
   * Get live status of a specific agent.
   * @param {string} agentId
   * @returns {object|null} Agent live status
   */
  getAgentLiveStatus(agentId) {
    const session = this._activeSessions.get(agentId);
    // Get last 10 events for this agent
    const recentEvents = this._events
      .filter((e) => e.agentId === agentId)
      .slice(0, 10);

    return {
      agentId,
      isActive: this._activeSessions.has(agentId),
      session: session || null,
      recentEvents,
    };
  }

  /**
   * Get all currently active agents/sessions.
   * @returns {object[]} Active session list
   */
  getActiveSessions() {
    const sessions = [];
    for (const [agentId, info] of this._activeSessions.entries()) {
      sessions.push({ agentId, ...info });
    }
    return sessions;
  }

  /**
   * Get real-time platform statistics.
   * @returns {object} Stats snapshot
   */
  getStats() {
    this._cleanMinuteWindow();
    const eventsPerMinute = this._minuteWindow.length;

    const countsByType = {};
    for (const [type, count] of this._eventCounts.entries()) {
      countsByType[type] = count;
    }

    return {
      totalEvents: this._events.length,
      activeAgents: this._activeSessions.size,
      eventsPerMinute,
      countsByType,
      guardrailsTriggered: countsByType.guardrail_trigger || 0,
      guardrailsBlocked: countsByType.guardrail_block || 0,
      errors: countsByType.error || 0,
      llmCalls: countsByType.llm_call || 0,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Update active session tracking based on event.
   * @private
   */
  _updateActiveSessions(event) {
    const { agentId, type } = event;
    if (!agentId) return;

    switch (type) {
      case 'execution_start':
        this._activeSessions.set(agentId, {
          startedAt: event.timestamp,
          lastActivity: event.timestamp,
          status: 'running',
          currentStep: event.step || null,
          executionId: event.executionId || null,
        });
        break;

      case 'execution_step':
        if (this._activeSessions.has(agentId)) {
          const session = this._activeSessions.get(agentId);
          session.lastActivity = event.timestamp;
          session.currentStep = event.step || session.currentStep;
        }
        break;

      case 'execution_complete':
      case 'error':
        // Remove from active sessions
        this._activeSessions.delete(agentId);
        break;

      default:
        // Update last activity for known sessions
        if (this._activeSessions.has(agentId)) {
          this._activeSessions.get(agentId).lastActivity = event.timestamp;
        }
        break;
    }
  }

  /**
   * Remove timestamps older than 60s from the rolling window.
   * @private
   */
  _cleanMinuteWindow() {
    const cutoff = Date.now() - 60000;
    while (this._minuteWindow.length > 0 && this._minuteWindow[0] < cutoff) {
      this._minuteWindow.shift();
    }
  }
}

// Singleton instance
const monitoringService = new MonitoringService();

module.exports = { monitoringService, EVENT_TYPES };
