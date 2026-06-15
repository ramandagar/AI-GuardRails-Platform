import React from 'react';
import clsx from 'clsx';
import { Bot, AlertTriangle, CheckCircle2, Loader2, Clock } from 'lucide-react';
import useMonitoringStore from '../../store/monitoringStore';

const statusConfig = {
  running: {
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    dot: 'bg-emerald-400',
    pulse: true,
    icon: Loader2,
    iconSpin: true,
  },
  idle: {
    color: 'text-slate-400',
    bg: 'bg-slate-500/10',
    border: 'border-slate-500/30',
    dot: 'bg-slate-400',
    pulse: false,
    icon: Clock,
    iconSpin: false,
  },
  error: {
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    dot: 'bg-red-400',
    pulse: true,
    icon: AlertTriangle,
    iconSpin: false,
  },
  completed: {
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/30',
    dot: 'bg-blue-400',
    pulse: false,
    icon: CheckCircle2,
    iconSpin: false,
  },
};

function AgentCard({ agent, onClick }) {
  const config = statusConfig[agent.status] || statusConfig.idle;
  const StatusIcon = config.icon;

  return (
    <button
      onClick={() => onClick?.(agent)}
      className={clsx(
        'w-full text-left p-3 rounded-lg border transition-all hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-primary-500/50',
        config.bg,
        config.border
      )}
    >
      <div className="flex items-center gap-2 mb-2">
        <div className="relative">
          <Bot className="w-5 h-5 text-slate-300" />
          <span
            className={clsx(
              'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-slate-900',
              config.dot,
              config.pulse && 'animate-pulse'
            )}
          />
        </div>
        <span className="text-sm font-medium text-slate-200 truncate flex-1">
          {agent.name || 'Unknown Agent'}
        </span>
        <div className={clsx('flex items-center gap-1', config.color)}>
          <StatusIcon className={clsx('w-3.5 h-3.5', config.iconSpin && 'animate-spin')} />
          <span className="text-[10px] font-semibold uppercase">{agent.status}</span>
        </div>
      </div>

      {agent.currentStep && (
        <p className="text-xs text-slate-400 truncate mb-1.5">
          {agent.currentStep}
        </p>
      )}

      {agent.guardrailsTriggered > 0 && (
        <div className="flex items-center gap-1 mt-1">
          <AlertTriangle className="w-3 h-3 text-yellow-400" />
          <span className="text-[10px] text-yellow-400 font-medium">
            {agent.guardrailsTriggered} guardrail{agent.guardrailsTriggered !== 1 ? 's' : ''} triggered
          </span>
        </div>
      )}
    </button>
  );
}

export default function ActiveAgentsPanel() {
  const activeAgents = useMonitoringStore((s) => s.activeAgents);

  return (
    <div className="flex flex-col h-full bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
        <h3 className="text-sm font-semibold text-slate-200">Active Agents</h3>
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-700 text-slate-300">
          {activeAgents.length}
        </span>
      </div>

      {/* Agent Grid */}
      <div className="flex-1 overflow-y-auto p-3 min-h-0">
        {activeAgents.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-500">
            <Bot className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-sm">No active agents</p>
            <p className="text-xs mt-1">Agents will appear when running</p>
          </div>
        ) : (
          <div className="grid gap-2">
            {activeAgents.map((agent) => (
              <AgentCard
                key={agent.id}
                agent={agent}
                onClick={(a) => {
                  // Could navigate to agent detail or show modal
                  console.log('Agent clicked:', a);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
