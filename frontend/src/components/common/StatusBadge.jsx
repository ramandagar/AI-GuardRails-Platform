import React from 'react';
import clsx from 'clsx';

const statusConfig = {
  // Agent statuses
  draft: { color: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  active: { color: 'bg-success-50 text-success-700', dot: 'bg-success-500' },
  inactive: { color: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  suspended: { color: 'bg-danger-50 text-danger-700', dot: 'bg-danger-500' },

  // Execution statuses
  running: { color: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
  completed: { color: 'bg-success-50 text-success-700', dot: 'bg-success-500' },
  aborted: { color: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },

  // Test statuses
  passed: { color: 'bg-success-50 text-success-700', dot: 'bg-success-500' },
  failed: { color: 'bg-danger-50 text-danger-700', dot: 'bg-danger-500' },
  pending: { color: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
  skipped: { color: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },

  // Payment statuses
  paid: { color: 'bg-success-50 text-success-700', dot: 'bg-success-500' },
  refunded: { color: 'bg-warning-50 text-warning-700', dot: 'bg-warning-500' },
  processing: { color: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },

  // Guardrail statuses
  enabled: { color: 'bg-success-50 text-success-700', dot: 'bg-success-500' },
  disabled: { color: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },

  // Guardrail actions
  allow: { color: 'bg-success-50 text-success-700', dot: 'bg-success-500' },
  block: { color: 'bg-danger-50 text-danger-700', dot: 'bg-danger-500' },
  modify: { color: 'bg-warning-50 text-warning-700', dot: 'bg-warning-500' },
  flag: { color: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },

  // Severity
  low: { color: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  medium: { color: 'bg-warning-50 text-warning-700', dot: 'bg-warning-500' },
  high: { color: 'bg-orange-50 text-orange-700', dot: 'bg-orange-500' },
  critical: { color: 'bg-danger-50 text-danger-700', dot: 'bg-danger-500' },
};

export default function StatusBadge({ status, size = 'sm', showDot = true }) {
  if (!status) return null;

  const normalizedStatus = status.toLowerCase();
  const config = statusConfig[normalizedStatus] || {
    color: 'bg-slate-100 text-slate-600',
    dot: 'bg-slate-400',
  };

  const sizeClasses = {
    xs: 'px-1.5 py-0.5 text-[10px]',
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-sm',
  };

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 font-medium rounded-full',
        config.color,
        sizeClasses[size]
      )}
    >
      {showDot && (
        <span className={clsx('w-1.5 h-1.5 rounded-full', config.dot)} />
      )}
      {status.charAt(0).toUpperCase() + status.slice(1).toLowerCase()}
    </span>
  );
}
