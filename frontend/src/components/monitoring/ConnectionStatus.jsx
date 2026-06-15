import React from 'react';
import clsx from 'clsx';
import { Wifi, WifiOff, Loader2, RefreshCw } from 'lucide-react';
import useMonitoringStore from '../../store/monitoringStore';

const statusConfig = {
  connected: {
    icon: Wifi,
    label: 'Connected',
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    dot: 'bg-emerald-400',
  },
  disconnected: {
    icon: WifiOff,
    label: 'Disconnected',
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    dot: 'bg-red-400',
  },
  reconnecting: {
    icon: Loader2,
    label: 'Reconnecting',
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    dot: 'bg-amber-400',
  },
};

export default function ConnectionStatus({ onReconnect }) {
  const connected = useMonitoringStore((s) => s.connected);
  const reconnecting = useMonitoringStore((s) => s.reconnecting);
  const reconnectAttempt = useMonitoringStore((s) => s.reconnectAttempt);
  const latency = useMonitoringStore((s) => s.latency);

  const status = reconnecting ? 'reconnecting' : connected ? 'connected' : 'disconnected';
  const config = statusConfig[status];
  const StatusIcon = config.icon;

  return (
    <div
      className={clsx(
        'flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-colors',
        config.bg,
        connected ? 'border-emerald-500/20' : reconnecting ? 'border-amber-500/20' : 'border-red-500/20'
      )}
    >
      <div className="relative flex items-center gap-1.5">
        <StatusIcon
          className={clsx(
            'w-3.5 h-3.5',
            config.color,
            (reconnecting || connected) && 'animate-pulse'
          )}
        />
        <span className={clsx('text-xs font-medium', config.color)}>{config.label}</span>
      </div>

      {connected && latency > 0 && (
        <span className="text-[10px] text-slate-500 tabular-nums">
          {latency}ms
        </span>
      )}

      {reconnecting && reconnectAttempt > 0 && (
        <span className="text-[10px] text-amber-400">
          (attempt {reconnectAttempt})
        </span>
      )}

      {!connected && !reconnecting && onReconnect && (
        <button
          onClick={onReconnect}
          className="ml-1 p-0.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
          title="Reconnect"
        >
          <RefreshCw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
