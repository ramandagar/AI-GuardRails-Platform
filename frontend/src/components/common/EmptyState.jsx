import React from 'react';
import { Inbox } from 'lucide-react';
import clsx from 'clsx';

export default function EmptyState({
  title = 'Nothing here yet',
  description = 'Get started by creating your first item.',
  icon: Icon = Inbox,
  action,
  actionLabel = 'Create New',
  className,
}) {
  return (
    <div className={clsx('flex flex-col items-center justify-center py-12 px-6 text-center', className)}>
      <div className="flex items-center justify-center w-16 h-16 bg-slate-100 rounded-2xl mb-4">
        <Icon className="w-8 h-8 text-slate-400" />
      </div>
      <h3 className="text-base font-semibold text-slate-900 mb-1">{title}</h3>
      <p className="text-sm text-slate-500 max-w-sm mb-4">{description}</p>
      {action && (
        <button
          onClick={action}
          className="px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
