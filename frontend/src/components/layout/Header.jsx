import React, { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  ChevronRight,
  User,
  LogOut,
  Shield,
  Eye,
  Wrench,
} from 'lucide-react';
import clsx from 'clsx';
import useAuthStore from '../../store/authStore';
import useAppStore from '../../store/appStore';

const routeTitles = {
  '/dashboard': 'Dashboard',
  '/dashboard/agents': 'Agents',
  '/dashboard/guardrails': 'Guardrails',
  '/dashboard/executions': 'Executions',
  '/dashboard/testing': 'Testing',
  '/dashboard/trust': 'Trust Scores',
  '/dashboard/payments': 'Payments',
  '/dashboard/settings': 'Settings',
  '/dashboard/teams': 'Teams',
  '/dashboard/analytics': 'Analytics',
  '/dashboard/deployments': 'Deployments',
  '/dashboard/monitoring': 'Monitoring',
  '/dashboard/memory': 'Memory Shield',
  '/dashboard/agent-identity': 'Agent Identity',
  '/dashboard/action-termination': 'Action Termination',
  '/dashboard/model-gate': 'Model Gate',
  '/dashboard/incident-replay': 'Incident Replay',
  '/dashboard/trust-graph': 'Trust Graph',
};

const roleOptions = [
  { value: 'admin', label: 'Admin', icon: Shield, color: 'text-primary-600' },
  { value: 'operator', label: 'Operator', icon: Wrench, color: 'text-warning-600' },
  { value: 'viewer', label: 'Viewer', icon: Eye, color: 'text-slate-600' },
];

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const { notifications, setRoleView, roleView, sidebarCollapsed } = useAppStore();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const menuRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/dashboard') return 'Dashboard';
    const match = Object.entries(routeTitles).find(([key]) =>
      path === key || (key !== '/dashboard' && path.startsWith(key))
    );
    return match ? match[1] : 'Page';
  };

  const getBreadcrumbs = () => {
    const paths = location.pathname.split('/').filter(Boolean);
    const crumbs = [{ name: 'Dashboard', path: '/dashboard' }];
    let currentPath = '';
    paths.forEach((segment) => {
      currentPath += `/${segment}`;
      if (currentPath === '/dashboard') return; // skip duplicate
      const title = routeTitles[currentPath] || segment.charAt(0).toUpperCase() + segment.slice(1);
      crumbs.push({ name: title, path: currentPath });
    });
    return crumbs;
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-6 bg-white border-b border-slate-200">
      {/* Left: Title and Breadcrumb */}
      <div className="flex items-center gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{getPageTitle()}</h2>
          <nav className="flex items-center gap-1 text-xs text-slate-500">
            {getBreadcrumbs().map((crumb, index) => (
              <React.Fragment key={crumb.path}>
                {index > 0 && <ChevronRight className="w-3 h-3" />}
                <button
                  onClick={() => navigate(crumb.path)}
                  className={clsx(
                    'hover:text-slate-700 transition-colors',
                    index === getBreadcrumbs().length - 1 && 'text-slate-900 font-medium'
                  )}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </nav>
        </div>
      </div>

      {/* Right: Search, Notifications, User */}
      <div className="flex items-center gap-3">
        {/* Search */}
        <div className="hidden md:flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg w-64">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search..."
            className="bg-transparent text-sm text-slate-700 placeholder-slate-400 outline-none w-full"
          />
        </div>

        {/* Role indicator badge */}
        <span
          className={clsx(
            'hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium',
            roleView === 'admin' && 'bg-primary-50 text-primary-700',
            roleView === 'operator' && 'bg-warning-50 text-warning-700',
            roleView === 'viewer' && 'bg-slate-100 text-slate-600'
          )}
        >
          {roleView.charAt(0).toUpperCase() + roleView.slice(1)} View
        </span>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 flex items-center justify-center w-4 h-4 text-[10px] font-bold text-white bg-danger-500 rounded-full">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg animate-slide-down">
              <div className="px-4 py-3 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-slate-500">
                    No notifications
                  </div>
                ) : (
                  notifications.slice(0, 5).map((notif) => (
                    <div
                      key={notif.id}
                      className={clsx(
                        'px-4 py-3 border-b border-slate-50 hover:bg-slate-50 transition-colors',
                        !notif.read && 'bg-primary-50'
                      )}
                    >
                      <p className="text-sm text-slate-700">{notif.message || notif.type}</p>
                      <p className="text-xs text-slate-400 mt-1">
                        {new Date(notif.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Menu */}
        <div ref={menuRef} className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <div className="flex items-center justify-center w-8 h-8 bg-primary-100 text-primary-700 rounded-full text-sm font-semibold">
              {user?.name
                ?.split(' ')
                .map((n) => n[0])
                .join('')
                .toUpperCase()
                .slice(0, 2) || 'U'}
            </div>
            <span className="hidden sm:block text-sm font-medium text-slate-700">
              {user?.name || 'User'}
            </span>
          </button>

          {showUserMenu && (
            <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg animate-slide-down">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-sm font-medium text-slate-900">{user?.name}</p>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>

              {/* Role switcher */}
              <div className="px-3 py-2 border-b border-slate-100">
                <p className="px-1 mb-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  Switch Role
                </p>
                {roleOptions.map((role) => {
                  const Icon = role.icon;
                  return (
                    <button
                      key={role.value}
                      onClick={() => {
                        setRoleView(role.value);
                        setShowUserMenu(false);
                      }}
                      className={clsx(
                        'flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm transition-colors',
                        roleView === role.value
                          ? 'bg-primary-50 text-primary-700 font-medium'
                          : 'text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      <Icon className={clsx('w-4 h-4', role.color)} />
                      {role.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-1.5">
                <button
                  onClick={() => {
                    navigate('/dashboard/settings');
                    setShowUserMenu(false);
                  }}
                  className="flex items-center gap-2 w-full px-3 py-2 rounded-md text-sm text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  <User className="w-4 h-4" />
                  Profile Settings
                </button>
                <button
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  className="flex items-center gap-2 w-full px-3 py-2 rounded-md text-sm text-danger-600 hover:bg-danger-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
