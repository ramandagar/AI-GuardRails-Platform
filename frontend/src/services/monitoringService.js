import api from './api';

const WS_RECONNECT_DELAYS = [1000, 2000, 4000, 8000, 16000];
const MAX_BUFFER_SIZE = 500;

class MonitoringService {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.reconnecting = false;
    this.reconnectAttempt = 0;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.listeners = new Map();
    this.eventBuffer = [];
    this.subscribedChannels = new Set();
    this.latency = 0;
    this._lastPingTime = null;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/monitoring`;

    try {
      this.ws = new WebSocket(wsUrl);
    } catch (err) {
      this._emit('error', { message: 'Failed to create WebSocket connection', error: err });
      this._scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.connected = true;
      this.reconnecting = false;
      this.reconnectAttempt = 0;
      this._startPing();
      this._emit('connected', { timestamp: Date.now() });

      // Resubscribe to channels
      for (const channel of this.subscribedChannels) {
        this._send({ type: 'subscribe', channel });
      }

      // Flush buffered events
      if (this.eventBuffer.length > 0) {
        this._emit('buffered', { count: this.eventBuffer.length });
        this.eventBuffer = [];
      }
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === 'pong') {
          this.latency = Date.now() - (this._lastPingTime || Date.now());
          this._emit('latency', { latency: this.latency });
          return;
        }

        this._emit('event', data);
        this._emit(data.type || 'message', data);
      } catch (err) {
        this._emit('error', { message: 'Failed to parse WebSocket message', error: err });
      }
    };

    this.ws.onerror = (error) => {
      this._emit('error', { message: 'WebSocket error', error });
    };

    this.ws.onclose = (event) => {
      this.connected = false;
      this._stopPing();
      this._emit('disconnected', { code: event.code, reason: event.reason, timestamp: Date.now() });

      if (!event.wasClean) {
        this._scheduleReconnect();
      }
    };
  }

  disconnect() {
    this._stopPing();
    clearTimeout(this.reconnectTimer);
    this.reconnecting = false;
    this.reconnectAttempt = 0;

    if (this.ws) {
      this.ws.onclose = null; // Prevent reconnect on intentional close
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }

    this.connected = false;
    this._emit('disconnected', { code: 1000, reason: 'Client disconnect', timestamp: Date.now() });
  }

  subscribe(channel) {
    this.subscribedChannels.add(channel);
    if (this.connected) {
      this._send({ type: 'subscribe', channel });
    }
  }

  unsubscribe(channel) {
    this.subscribedChannels.delete(channel);
    if (this.connected) {
      this._send({ type: 'unsubscribe', channel });
    }
  }

  on(eventType, callback) {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType).add(callback);

    // Return unsubscribe function
    return () => {
      const set = this.listeners.get(eventType);
      if (set) {
        set.delete(callback);
        if (set.size === 0) this.listeners.delete(eventType);
      }
    };
  }

  off(eventType, callback) {
    const set = this.listeners.get(eventType);
    if (set) {
      if (callback) {
        set.delete(callback);
      } else {
        this.listeners.delete(eventType);
      }
    }
  }

  getLatency() {
    return this.latency;
  }

  isConnected() {
    return this.connected;
  }

  _send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  _emit(eventType, data) {
    const set = this.listeners.get(eventType);
    if (set) {
      for (const cb of set) {
        try {
          cb(data);
        } catch (err) {
          console.error(`Error in monitoring event listener (${eventType}):`, err);
        }
      }
    }

    // Buffer events during reconnect
    if (!this.connected && eventType === 'event') {
      if (this.eventBuffer.length < MAX_BUFFER_SIZE) {
        this.eventBuffer.push(data);
      }
    }
  }

  _startPing() {
    this._stopPing();
    this.pingTimer = setInterval(() => {
      this._lastPingTime = Date.now();
      this._send({ type: 'ping', timestamp: this._lastPingTime });
    }, 30000);
  }

  _stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _scheduleReconnect() {
    if (this.reconnecting) return;
    this.reconnecting = true;

    const delay = WS_RECONNECT_DELAYS[Math.min(this.reconnectAttempt, WS_RECONNECT_DELAYS.length - 1)];
    this.reconnectAttempt++;

    this._emit('reconnecting', { attempt: this.reconnectAttempt, delay, timestamp: Date.now() });

    this.reconnectTimer = setTimeout(() => {
      this.reconnecting = false;
      this.connect();
    }, delay);
  }
}

// Singleton
const monitoringService = new MonitoringService();

export default monitoringService;
