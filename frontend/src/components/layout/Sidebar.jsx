import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Bot,
  Shield,
  PlayCircle,
  FlaskConical,
  Award,
  CreditCard,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
  ShieldCheck,
  Users,
  BarChart3,
  Rocket,
  Activity,
  Database,
  Fingerprint,
  Zap,
  GitBranch,
  FileText,
  Network,
} from 'lucide-react';
import clsx from 'clsx';
import useAuthStore from '../../store/authStore';
import useAppStore from '../../store/appStore';

const navigation = [
  {
    label: 'OVERVIEW',
    items: [
      { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'AGENTS',
    items: [
      { name: 'Agents', path: '/dashboard/agents', icon: Bot },
    ],
  },
  {
    label: 'CONTROL',
    items: [
      { name: 'Guardrails', path: '/dashboard/guardrails', icon: Shield },
      { name: 'Executions', path: '/dashboard/executions', icon: PlayCircle },
    ],
  },
  {
    label: 'QUALITY',
    items: [
      { name: 'Testing', path: '/dashboard/testing', icon: FlaskConical },
      { name: 'Trust Scores', path: '/dashboard/trust', icon: Award },
    ],
  },
  {
    label: 'COLLABORATE',
    items: [
      { name: 'Teams', path: '/dashboard/teams', icon: Users },
    ],
  },
  {
    label: 'INSIGHTS',
    items: [
      { name: 'Analytics', path: '/dashboard/analytics', icon: BarChart3 },
      { name: 'Deployments', path: '/dashboard/deployments', icon: Rocket },
      { name: 'Monitoring', path: '/dashboard/monitoring', icon: Activity },
    ],
  },
  {
    label: 'BILLING',
    items: [
      { name: 'Payments', path: '/dashboard/payments', icon: CreditCard },
      { name: 'Pricing', path: '/pricing', icon: CreditCard },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { name: 'Settings', path: '/dashboard/settings', icon: Settings },
    ],
  },
  {
    label: 'AI-NATIVE',
    items: [
      { name: 'Memory Shield', path: '/dashboard/memory', icon: Database },
      { name: 'Agent Identity', path: '/dashboard/agent-identity', icon: Fingerprint },
      { name: 'Action Termination', path: '/dashboard/action-termination', icon: Zap },
      { name: 'Model Gate', path: '/dashboard/model-gate', icon: GitBranch },
      { name: 'Incident Replay', path: '/dashboard/incident-replay', icon: FileText },
      { name: 'Trust Graph', path: '/dashboard/trust-graph', icon: Network },
    ],
  },
];

export default function Sidebar() {
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const { sidebarCollapsed, toggleSidebar } = useAppStore();

  const isActive = (path) => {
    if (path === '/dashboard') return location.pathname === '/dashboard';
    return location.pathname.startsWith(path);
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const roleColors = {
    admin: 'bg-primary-100 text-primary-700',
    operator: 'bg-warning-100 text-warning-700',
    viewer: 'bg-slate-100 text-slate-700',
  };

  return (
    <aside
      className={clsx(
        'flex flex-col h-screen bg-white border-r border-slate-200 transition-all duration-300 ease-in-out',
        sidebarCollapsed ? 'w-[68px]' : 'w-[260px]'
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 h-16 border-b border-slate-200 shrink-0">
        <div className="flex items-center justify-center w-9 h-9 bg-primary-600 rounded-lg shrink-0">
          <ShieldCheck className="w-5 h-5 text-white" />
        </div>
        {!sidebarCollapsed && (
          <div className="overflow-hidden">
            <h1 className="text-base font-bold text-slate-900 truncate">Guardrails AI</h1>
            <p className="text-[10px] text-slate-500 truncate">Agent Safety Platform</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3">
        {navigation.map((group) => (
          <div key={group.label} className="mb-5">
            {!sidebarCollapsed && (
              <p className="px-3 mb-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-widest">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={clsx(
                      'sidebar-item',
                      active && 'sidebar-item-active'
                    )}
                    title={sidebarCollapsed ? item.name : undefined}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    {!sidebarCollapsed && <span>{item.name}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Collapse toggle */}
      <div className="px-3 py-2 border-t border-slate-100">
        <button
          onClick={toggleSidebar}
          className="sidebar-item w-full justify-center"
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-[18px] h-[18px]" />
          ) : (
            <>
              <ChevronLeft className="w-[18px] h-[18px]" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>

      {/* User info */}
      <div className="border-t border-slate-200 p-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 bg-primary-100 text-primary-700 rounded-full text-sm font-semibold shrink-0">
            {getInitials(user?.name)}
          </div>
          {!sidebarCollapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">{user?.name || 'User'}</p>
              <span
                className={clsx(
                  'inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase',
                  roleColors[user?.role] || roleColors.viewer
                )}
              >
                {user?.role || 'viewer'}
              </span>
            </div>
          )}
          {!sidebarCollapsed && (
            <button
              onClick={logout}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
