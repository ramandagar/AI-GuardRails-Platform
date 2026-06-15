import React from 'react';
import clsx from 'clsx';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export default function Card({
  title,
  subtitle,
  icon: Icon,
  metric,
  trend,
  trendLabel,
  loading = false,
  children,
  className,
  onClick,
}) {
  const trendConfig = {
    up: { icon: TrendingUp, color: 'text-success-600', bg: 'bg-success-50' },
    down: { icon: TrendingDown, color: 'text-danger-600', bg: 'bg-danger-50' },
    neutral: { icon: Minus, color: 'text-slate-500', bg: 'bg-slate-50' },
  };

  const trendInfo = trend
    ? trendConfig[trend > 0 ? 'up' : trend < 0 ? 'down' : 'neutral']
    : null;

  return (
    <div
      className={clsx(
        'bg-white rounded-xl border border-slate-200 shadow-sm p-5',
        onClick && 'cursor-pointer card-hover',
        className
      )}
      onClick={onClick}
    >
      {loading ? (
        <div className="space-y-3">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-8 w-20" />
          <div className="skeleton h-3 w-16" />
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between mb-3">
            <div className="flex-1">
              <p className="text-sm font-medium text-slate-500">{title}</p>
              {subtitle && (
                <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
              )}
            </div>
            {Icon && (
              <div className="flex items-center justify-center w-10 h-10 bg-primary-50 rounded-lg">
                <Icon className="w-5 h-5 text-primary-600" />
              </div>
            )}
          </div>

          {metric !== undefined && (
            <div className="flex items-end gap-2">
              <p className="text-2xl font-bold text-slate-900">{metric}</p>
              {trendInfo && (
                <div className={clsx('flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-xs font-medium', trendInfo.bg, trendInfo.color)}>
                  {React.createElement(trendInfo.icon, { className: 'w-3 h-3' })}
                  {Math.abs(trend)}%
                </div>
              )}
            </div>
          )}

          {trendLabel && (
            <p className="text-xs text-slate-400 mt-1">{trendLabel}</p>
          )}

          {children}
        </>
      )}
    </div>
  );
}
