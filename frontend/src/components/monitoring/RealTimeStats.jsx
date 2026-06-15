import React, { useState, useEffect, useRef } from 'react';
import clsx from 'clsx';
import {
  Activity,
  Bot,
  ShieldAlert,
  AlertCircle,
  TrendingUp,
  Clock,
} from 'lucide-react';
import useMonitoringStore from '../../store/monitoringStore';

function AnimatedCounter({ value, duration = 600 }) {
  const [display, setDisplay] = useState(0);
  const prevRef = useRef(0);
  const frameRef = useRef(null);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    const startTime = performance.now();

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (end - start) * eased);
      setDisplay(current);

      if (progress < 1) {
        frameRef.current = requestAnimationFrame(animate);
      } else {
        prevRef.current = end;
      }
    };

    frameRef.current = requestAnimationFrame(animate);

    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [value, duration]);

  return <span>{display}</span>;
}

function StatCard({ icon: Icon, label, value, color, status }) {
  const colorClasses = {
    blue: 'text-blue-400 bg-blue-500/10',
    green: 'text-emerald-400 bg-emerald-500/10',
    yellow: 'text-yellow-400 bg-yellow-500/10',
    red: 'text-red-400 bg-red-500/10',
    slate: 'text-slate-400 bg-slate-500/10',
  };

  const statusDot = {
    green: 'bg-emerald-400',
    yellow: 'bg-yellow-400',
    red: 'bg-red-400',
  };

  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-slate-900 rounded-lg border border-slate-800">
      <div className={clsx('p-2 rounded-lg', colorClasses[color] || colorClasses.slate)}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] uppercase font-semibold text-slate-500 tracking-wider">{label}</p>
        <div className="flex items-center gap-1.5">
          <span className="text-lg font-bold text-slate-100 tabular-nums">
            <AnimatedCounter value={value} />
          </span>
          {status && (
            <span className={clsx('w-2 h-2 rounded-full', statusDot[status])} />
          )}
        </div>
      </div>
    </div>
  );
}

export default function RealTimeStats() {
  const stats = useMonitoringStore((s) => s.stats);
  const connected = useMonitoringStore((s) => s.connected);

  // Determine health status
  const healthStatus = !connected
    ? 'red'
    : stats.errors > 10
    ? 'red'
    : stats.errors > 0
    ? 'yellow'
    : 'green';

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      <StatCard
        icon={Activity}
        label="Events/min"
        value={stats.eventsPerMin}
        color="blue"
      />
      <StatCard
        icon={Bot}
        label="Active Agents"
        value={stats.activeAgents}
        color="green"
      />
      <StatCard
        icon={ShieldAlert}
        label="Guardrails"
        value={stats.guardrailsTriggered}
        color="yellow"
      />
      <StatCard
        icon={AlertCircle}
        label="Errors"
        value={stats.errors}
        color="red"
        status={stats.errors > 0 ? 'red' : 'green'}
      />
      <StatCard
        icon={TrendingUp}
        label="Total Events"
        value={stats.totalEvents}
        color="slate"
      />
      <StatCard
        icon={Clock}
        label="Health"
        value={connected ? 1 : 0}
        color={healthStatus === 'green' ? 'green' : healthStatus === 'yellow' ? 'yellow' : 'red'}
        status={healthStatus}
      />
    </div>
  );
}
