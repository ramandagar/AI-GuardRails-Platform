import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Mail, Lock, Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import clsx from 'clsx';

const demoAccounts = [
  { role: 'Admin', email: 'admin@guardrails.local', password: 'admin123', color: 'bg-primary-50 text-primary-700 border-primary-200' },
  { role: 'Operator', email: 'operator@guardrails.local', password: 'operator123', color: 'bg-warning-50 text-warning-700 border-warning-200' },
  { role: 'Viewer', email: 'viewer@guardrails.local', password: 'viewer123', color: 'bg-slate-100 text-slate-600 border-slate-200' },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, loading, error, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const validate = () => {
    const errors = {};
    if (!email.trim()) {
      errors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Please enter a valid email address';
    }
    if (!password.trim()) {
      errors.password = 'Password is required';
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearError();
    if (!validate()) return;

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch {
      // Error is set in the store
    }
  };

  const fillDemo = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setFormErrors({});
    clearError();
  };

  return (
    <div className="min-h-screen flex">
      {/* Left panel - branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-72 h-72 bg-white rounded-full blur-3xl" />
          <div className="absolute bottom-20 right-20 w-96 h-96 bg-white rounded-full blur-3xl" />
        </div>
        <div className="relative z-10 flex flex-col justify-center px-16 text-white">
          <div className="flex items-center gap-3 mb-8">
            <div className="flex items-center justify-center w-12 h-12 bg-white/20 rounded-xl backdrop-blur-sm">
              <ShieldCheck className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-3xl font-bold">Guardrails AI</h1>
          </div>
          <h2 className="text-4xl font-bold leading-tight mb-4">
            Enterprise Agent<br />Safety Platform
          </h2>
          <p className="text-lg text-primary-100 max-w-md mb-8">
            Monitor, test, and enforce guardrails on your AI agents with comprehensive trust scoring and real-time execution tracing.
          </p>
          <div className="grid grid-cols-2 gap-4 max-w-md">
            {[
              { label: 'Active Agents', value: '24+' },
              { label: 'Guardrail Rules', value: '150+' },
              { label: 'Tests Run', value: '12K+' },
              { label: 'Uptime', value: '99.9%' },
            ].map((stat) => (
              <div key={stat.label} className="bg-white/10 backdrop-blur-sm rounded-xl px-4 py-3">
                <p className="text-2xl font-bold">{stat.value}</p>
                <p className="text-sm text-primary-200">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel - login form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 bg-slate-50">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="flex items-center gap-3 mb-8 lg:hidden">
            <div className="flex items-center justify-center w-10 h-10 bg-primary-600 rounded-lg">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Guardrails AI</h1>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900">Welcome back</h2>
              <p className="text-sm text-slate-500 mt-1">Sign in to your account to continue</p>
            </div>

            {error && (
              <div className="flex items-center gap-2 px-4 py-3 mb-4 bg-danger-50 border border-danger-200 rounded-lg">
                <AlertCircle className="w-4 h-4 text-danger-500 shrink-0" />
                <p className="text-sm text-danger-700">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setFormErrors((p) => ({ ...p, email: undefined })); }}
                    placeholder="you@company.com"
                    className={clsx(
                      'w-full pl-10 pr-4 py-2.5 border rounded-lg text-sm text-slate-900 placeholder-slate-400 outline-none transition-colors',
                      formErrors.email ? 'border-danger-300 focus:ring-2 focus:ring-danger-100' : 'border-slate-300 focus:border-primary-500 focus:ring-2 focus:ring-primary-100'
                    )}
                    autoComplete="email"
                  />
                </div>
                {formErrors.email && <p className="text-xs text-danger-600 mt-1">{formErrors.email}</p>}
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setFormErrors((p) => ({ ...p, password: undefined })); }}
                    placeholder="Enter your password"
                    className={clsx(
                      'w-full pl-10 pr-10 py-2.5 border rounded-lg text-sm text-slate-900 placeholder-slate-400 outline-none transition-colors',
                      formErrors.password ? 'border-danger-300 focus:ring-2 focus:ring-danger-100' : 'border-slate-300 focus:border-primary-500 focus:ring-2 focus:ring-primary-100'
                    )}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {formErrors.password && <p className="text-xs text-danger-600 mt-1">{formErrors.password}</p>}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>
          </div>

          {/* Demo accounts */}
          <div className="mt-6">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 text-center">
              Demo Accounts
            </p>
            <div className="space-y-2">
              {demoAccounts.map((account) => (
                <button
                  key={account.role}
                  onClick={() => fillDemo(account)}
                  className={clsx(
                    'w-full flex items-center justify-between px-4 py-2.5 rounded-lg border text-sm transition-colors hover:shadow-sm',
                    account.color
                  )}
                >
                  <span className="font-medium">{account.role}</span>
                  <span className="text-xs opacity-70">{account.email}</span>
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-400 text-center mt-6">
            Click a demo account above to auto-fill credentials, then sign in.
          </p>
        </div>
      </div>
    </div>
  );
}
