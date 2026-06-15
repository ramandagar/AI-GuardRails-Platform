import React, { useRef, useEffect, useState } from 'react';
import { format } from 'date-fns';
import clsx from 'clsx';
import {
  Play,
  Pause,
  Filter,
  X,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
  Shield,
} from 'lucide-react';
import useMonitoringStore from '../../store/monitoringStore';

const eventTypeConfig = {
  success: {
    color: 'bg-emerald-500',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    text: 'text-emerald-400',
    icon: CheckCircle2,
    label: 'Success',
  },
  error: {
    color: 'bg-red-500',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    text: 'text-red-400',
    icon: XCircle,
    label: 'Error',
  },
  guardrail: {
    color: 'bg-yellow-500',
    bg: 'bg-yellow-500/10',
    border: 'border-yellow-500/20',
    text: 'text-yellow-400',
    icon: Shield,
    label: 'Guardrail',
  },
  info: {
    color: 'bg-blue-500',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    text: 'text-blue-400',
    icon: Info,
    label: 'Info',
  },
  warning: {
    color: 'bg-amber-500',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
    text: 'text-amber-400',
    icon: AlertTriangle,
    label: 'Warning',
  },
};

const eventTypes = ['success', 'error', 'guardrail', 'info', 'warning'];

export default function LiveEventFeed() {
  const events = useMonitoringStore((s) => s.events);
  const paused = useMonitoringStore((s) => s.paused);
  const setPaused = useMonitoringStore((s) => s.setPaused);
  const filters = useMonitoringStore((s) => s.filters);
  const setFilter = useMonitoringStore((s) => s.setFilter);
  const clearFilters = useMonitoringStore((s) => s.clearFilters);

  const feedRef = useRef(null);
  const [showFilters, setShowFilters] = useState(false);

  // Auto-scroll to top (newest events are at index 0)
  useEffect(() => {
    if (!paused && feedRef.current) {
      feedRef.current.scrollTop = 0;
    }
  }, [events, paused]);

  const filteredEvents = events.filter((e) => {
    if (filters.eventType && e.type !== filters.eventType) return false;
    if (filters.agentId && e.agentId !== filters.agentId) return false;
    return true;
  });

  const hasActiveFilters = filters.eventType || filters.agentId;

  return (
    <div className="flex flex-col h-full bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-slate-200">Live Event Feed</h3>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-700 text-slate-300">
            {filteredEvents.length}
          </span>
          {paused && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-400">
              <Pause className="w-3 h-3" /> Paused
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={clsx(
              'p-1.5 rounded-md transition-colors',
              hasActiveFilters
                ? 'bg-primary-600 text-white'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            )}
            title="Filter events"
          >
            <Filter className="w-4 h-4" />
          </button>
          <button
            onClick={() => setPaused(!paused)}
            className={clsx(
              'p-1.5 rounded-md transition-colors',
              paused
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            )}
            title={paused ? 'Resume' : 'Pause'}
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      {showFilters && (
        <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-800 bg-slate-800/50">
          <span className="text-xs text-slate-400">Type:</span>
          {eventTypes.map((type) => {
            const config = eventTypeConfig[type] || eventTypeConfig.info;
            return (
              <button
                key={type}
                onClick={() =>
                  setFilter('eventType', filters.eventType === type ? null : type)
                }
                className={clsx(
                  'px-2 py-0.5 rounded text-xs font-medium transition-colors',
                  filters.eventType === type
                    ? `${config.bg} ${config.text} ${config.border} border`
                    : 'text-slate-400 hover:text-slate-200 bg-slate-800'
                )}
              >
                {config.label}
              </button>
            );
          })}
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded text-xs text-slate-400 hover:text-slate-200"
            >
              <X className="w-3 h-3" /> Clear
            </button>
          )}
        </div>
      )}

      {/* Event List */}
      <div ref={feedRef} className="flex-1 overflow-y-auto p-3 space-y-2 min-h-0">
        {filteredEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-500">
            <Info className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-sm">No events yet</p>
            <p className="text-xs mt-1">Events will appear here in real time</p>
          </div>
        ) : (
          filteredEvents.map((event) => {
            const config = eventTypeConfig[event.type] || eventTypeConfig.info;
            const Icon = config.icon;

            return (
              <div
                key={event.id}
                className={clsx(
                  'flex gap-3 px-3 py-2.5 rounded-lg border transition-colors',
                  config.bg,
                  config.border,
                  'hover:brightness-110'
                )}
              >
                <div className={clsx('mt-0.5 shrink-0', config.text)}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={clsx('text-xs font-semibold uppercase', config.text)}>
                      {config.label}
                    </span>
                    {event.agentName && (
                      <span className="text-xs text-slate-400">
                        {event.agentName}
                      </span>
                    )}
                    <span className="ml-auto text-[10px] text-slate-500 shrink-0">
                      {format(new Date(event.timestamp), 'HH:mm:ss')}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {event.message || event.details || 'No details'}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
