import React, { useEffect, useCallback } from 'react';
import { Shield, Activity } from 'lucide-react';
import RealTimeStats from '../components/monitoring/RealTimeStats';
import LiveEventFeed from '../components/monitoring/LiveEventFeed';
import ActiveAgentsPanel from '../components/monitoring/ActiveAgentsPanel';
import ConnectionStatus from '../components/monitoring/ConnectionStatus';
import GuardrailAlertBanner from '../components/monitoring/GuardrailAlertBanner';
import PromptInjectionScanner from '../components/security/PromptInjectionScanner';
import PIIRedactor from '../components/security/PIIRedactor';
import monitoringService from '../services/monitoringService';
import useMonitoringStore from '../store/monitoringStore';

export default function MonitoringPage() {
  const setConnected = useMonitoringStore((s) => s.setConnected);
  const setReconnecting = useMonitoringStore((s) => s.setReconnecting);
  const setLatency = useMonitoringStore((s) => s.setLatency);
  const addEvent = useMonitoringStore((s) => s.addEvent);
  const setActiveAgents = useMonitoringStore((s) => s.setActiveAgents);
  const updateStats = useMonitoringStore((s) => s.updateStats);
  const addAlert = useMonitoringStore((s) => s.addAlert);

  const handleConnect = useCallback(() => {
    monitoringService.connect();
  }, []);

  useEffect(() => {
    // Set up event listeners
    const unsubscribers = [
      monitoringService.on('connected', () => {
        setConnected(true);
        setReconnecting(false, 0);
      }),

      monitoringService.on('disconnected', () => {
        setConnected(false);
      }),

      monitoringService.on('reconnecting', (data) => {
        setReconnecting(true, data.attempt);
      }),

      monitoringService.on('latency', (data) => {
        setLatency(data.latency);
      }),

      monitoringService.on('event', (data) => {
        addEvent(data);
      }),

      monitoringService.on('agents', (data) => {
        if (data.agents) setActiveAgents(data.agents);
      }),

      monitoringService.on('stats', (data) => {
        updateStats(data);
      }),

      monitoringService.on('guardrail_alert', (data) => {
        addAlert(data);
      }),
    ];

    // Connect to WebSocket
    monitoringService.connect();

    // Subscribe to channels
    monitoringService.subscribe('events');
    monitoringService.subscribe('agents');
    monitoringService.subscribe('stats');
    monitoringService.subscribe('alerts');

    return () => {
      // Cleanup
      unsubscribers.forEach((unsub) => unsub());
      monitoringService.disconnect();
    };
  }, [setConnected, setReconnecting, setLatency, addEvent, setActiveAgents, updateStats, addAlert]);

  // Simulate some demo data if no real WebSocket connection
  useEffect(() => {
    const demoTimer = setTimeout(() => {
      const store = useMonitoringStore.getState();
      if (store.events.length === 0 && !store.connected) {
        // Add demo events to show the UI working
        const demoEvents = [
          { type: 'info', agentName: 'Agent Alpha', message: 'Started processing user query', timestamp: new Date().toISOString() },
          { type: 'success', agentName: 'Agent Alpha', message: 'Response generated successfully (450 tokens)', timestamp: new Date(Date.now() - 2000).toISOString() },
          { type: 'guardrail', agentName: 'Agent Beta', message: 'Content filter triggered: potential PII detected in output', timestamp: new Date(Date.now() - 5000).toISOString() },
          { type: 'info', agentName: 'Agent Gamma', message: 'Executing tool call: search_documents', timestamp: new Date(Date.now() - 8000).toISOString() },
          { type: 'warning', agentName: 'Agent Beta', message: 'Rate limit approaching: 85% of quota used', timestamp: new Date(Date.now() - 12000).toISOString() },
          { type: 'error', agentName: 'Agent Delta', message: 'LLM request timed out after 30s', timestamp: new Date(Date.now() - 15000).toISOString() },
          { type: 'success', agentName: 'Agent Gamma', message: 'Tool call completed: 3 documents found', timestamp: new Date(Date.now() - 18000).toISOString() },
        ];
        demoEvents.forEach((e) => addEvent(e));

        setActiveAgents([
          { id: 'a1', name: 'Agent Alpha', status: 'running', currentStep: 'Generating response...', guardrailsTriggered: 0 },
          { id: 'a2', name: 'Agent Beta', status: 'idle', currentStep: null, guardrailsTriggered: 1 },
          { id: 'a3', name: 'Agent Gamma', status: 'running', currentStep: 'Executing tool: search_documents', guardrailsTriggered: 0 },
          { id: 'a4', name: 'Agent Delta', status: 'error', currentStep: 'Retrying after timeout...', guardrailsTriggered: 0 },
        ]);

        updateStats({
          eventsPerMin: 42,
          activeAgents: 4,
          guardrailsTriggered: 1,
          errors: 1,
          totalEvents: 7,
        });
      }
    }, 1500);

    return () => clearTimeout(demoTimer);
  }, []);

  return (
    <div className="flex flex-col h-full gap-4 p-4 bg-slate-950 min-h-0">
      {/* Alert Banner Overlay */}
      <GuardrailAlertBanner />

      {/* Page Header */}
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary-600/10 rounded-lg">
            <Activity className="w-5 h-5 text-primary-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-100">Real-Time Monitoring</h1>
            <p className="text-xs text-slate-500">Live agent activity, guardrails, and security scanning</p>
          </div>
        </div>
        <ConnectionStatus onReconnect={handleConnect} />
      </div>

      {/* Stats Bar */}
      <div className="shrink-0">
        <RealTimeStats />
      </div>

      {/* Main Content */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-5 gap-4 min-h-0">
        {/* Left: Event Feed (60%) */}
        <div className="lg:col-span-3 min-h-[400px] lg:min-h-0">
          <LiveEventFeed />
        </div>

        {/* Right: Active Agents (40%) */}
        <div className="lg:col-span-2 min-h-[300px] lg:min-h-0">
          <ActiveAgentsPanel />
        </div>
      </div>

      {/* Security Tools Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 shrink-0">
        {/* Prompt Injection Scanner */}
        <div className="bg-slate-900 rounded-xl border border-slate-800 p-4">
          <div className="flex items-center gap-2 mb-4">
            <Shield className="w-4 h-4 text-red-400" />
            <h3 className="text-sm font-semibold text-slate-200">Prompt Injection Scanner</h3>
          </div>
          <PromptInjectionScanner />
        </div>

        {/* PII Redactor */}
        <div className="bg-slate-900 rounded-xl border border-slate-800 p-4">
          <div className="flex items-center gap-2 mb-4">
            <Shield className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-200">PII Redactor</h3>
          </div>
          <PIIRedactor />
        </div>
      </div>
    </div>
  );
}
