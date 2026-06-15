import React, { useEffect, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './components/auth/LoginPage';

const LandingPage = React.lazy(() => import('./pages/LandingPage'));
const PricingPage = React.lazy(() => import('./pages/PricingPage'));
const OnboardingPage = React.lazy(() => import('./pages/OnboardingPage'));

const DashboardPage = React.lazy(() => import('./pages/DashboardPage'));
const AgentsPage = React.lazy(() => import('./pages/AgentsPage'));
const GuardrailsPage = React.lazy(() => import('./pages/GuardrailsPage'));
const ExecutionsPage = React.lazy(() => import('./pages/ExecutionsPage'));
const TestingPage = React.lazy(() => import('./pages/TestingPage'));
const TrustPage = React.lazy(() => import('./pages/TrustPage'));
const PaymentsPage = React.lazy(() => import('./pages/PaymentsPage'));
const SettingsPage = React.lazy(() => import('./pages/SettingsPage'));
const TeamsPage = React.lazy(() => import('./pages/TeamsPage'));
const AnalyticsPage = React.lazy(() => import('./pages/AnalyticsPage'));
const DeploymentsPage = React.lazy(() => import('./pages/DeploymentsPage'));
const MonitoringPage = React.lazy(() => import('./pages/MonitoringPage'));
const MemoryPage = React.lazy(() => import('./pages/MemoryPage'));
const AgentIdentityPage = React.lazy(() => import('./pages/AgentIdentityPage'));
const ActionTerminationPage = React.lazy(() => import('./pages/ActionTerminationPage'));
const ModelGatePage = React.lazy(() => import('./pages/ModelGatePage'));
const IncidentReplayPage = React.lazy(() => import('./pages/IncidentReplayPage'));
const TrustGraphPage = React.lazy(() => import('./pages/TrustGraphPage'));

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading, checkAuth } = useAuth();

  useEffect(() => {
    // Validate token on mount to catch expired/invalid tokens
    checkAuth();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function PublicRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-10 h-10 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function LandingRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-10 h-10 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function ErrorBoundary({ children }) {
  const [hasError, setHasError] = React.useState(false);
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    const handler = (event) => {
      setHasError(true);
      setError(event.error);
      event.preventDefault();
    };
    window.addEventListener('error', handler);
    return () => window.removeEventListener('error', handler);
  }, []);

  if (hasError) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <div className="text-center p-8 bg-white rounded-xl border border-slate-200 shadow-sm max-w-md">
          <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl">!</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900 mb-2">Something went wrong</h2>
          <p className="text-sm text-slate-500 mb-4">{error?.message || 'An unexpected error occurred'}</p>
          <button
            onClick={() => { setHasError(false); setError(null); window.location.href = '/dashboard'; }}
            className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700"
          >
            Reload Page
          </button>
        </div>
      </div>
    );
  }

  return children;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense
        fallback={
          <div className="flex items-center justify-center h-screen">
            <div className="flex flex-col items-center gap-4">
              <div className="w-10 h-10 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
              <p className="text-sm text-slate-500">Loading page...</p>
            </div>
          </div>
        }
      >
        <Routes>
          {/* Public marketing pages — shown only when not logged in */}
          <Route
            path="/"
            element={
              <LandingRoute>
                <LandingPage />
              </LandingRoute>
            }
          />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />

          <Route
            path="/login"
            element={
              <PublicRoute>
                <LoginPage />
              </PublicRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="agents/*" element={<AgentsPage />} />
            <Route path="guardrails/*" element={<GuardrailsPage />} />
            <Route path="executions/*" element={<ExecutionsPage />} />
            <Route path="testing/*" element={<TestingPage />} />
            <Route path="trust" element={<TrustPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="teams" element={<TeamsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="deployments" element={<DeploymentsPage />} />
            <Route path="monitoring" element={<MonitoringPage />} />
            <Route path="memory" element={<MemoryPage />} />
            <Route path="agent-identity" element={<AgentIdentityPage />} />
            <Route path="action-termination" element={<ActionTerminationPage />} />
            <Route path="model-gate" element={<ModelGatePage />} />
            <Route path="incident-replay" element={<IncidentReplayPage />} />
            <Route path="trust-graph" element={<TrustGraphPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
