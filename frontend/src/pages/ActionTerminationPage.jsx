import React, { useState, useEffect, useCallback } from 'react';
import { Zap, ShieldOff, RotateCcw, Loader2, AlertTriangle, CheckCircle, XCircle, AlertOctagon, Activity } from 'lucide-react';
import clsx from 'clsx';
import actionService from '../services/actionService';
import { agentService } from '../services/agentService';

function BreakerCard({ breaker, onTrip, onReset, loading }) {
  const isOpen = breaker.state === 'open';
  const isHalfOpen = breaker.state === 'half_open';
  const stateColor = isOpen ? 'border-l-red-500' : isHalfOpen ? 'border-l-amber-500' : 'border-l-emerald-500';
  const stateBg = isOpen ? 'bg-red-50' : isHalfOpen ? 'bg-amber-50' : 'bg-emerald-50';
  const stateText = isOpen ? 'text-red-700' : isHalfOpen ? 'text-amber-700' : 'text-emerald-700';

  return (
    <div className={clsx('bg-white rounded-xl border border-slate-200 shadow-sm border-l-4', stateColor)}>
      <div className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{breaker.name || `Breaker ${breaker.id}`}</h3>
            <p className="text-xs text-slate-400 mt-0.5">Agent: {breaker.agent_id || 'N/A'}</p>
          </div>
          <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-full', stateBg, stateText)}>
            {isOpen ? <XCircle className="w-3 h-3" /> : isHalfOpen ? <AlertOctagon className="w-3 h-3" /> : <CheckCircle className="w-3 h-3" />}
            {isOpen ? 'TRIPPED' : isHalfOpen ? 'HALF-OPEN' : 'CLOSED'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="px-3 py-2 bg-slate-50 rounded-lg">
            <p className="text-[10px] uppercase font-semibold text-slate-400">Failures</p>
            <p className="text-sm font-bold text-slate-700">{breaker.current_failures ?? 0} / {breaker.failure_threshold ?? 5}</p>
          </div>
          <div className="px-3 py-2 bg-slate-50 rounded-lg">
            <p className="text-[10px] uppercase font-semibold text-slate-400">Last Tripped</p>
            <p className="text-xs font-medium text-slate-700">
              {breaker.tripped_at ? new Date(breaker.tripped_at).toLocaleString() : 'Never'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
          {!isOpen ? (
            <button
              onClick={() => onTrip(breaker.id)}
              disabled={loading === breaker.id}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50"
            >
              {loading === breaker.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldOff className="w-3 h-3" />}
              Trip Breaker
            </button>
          ) : (
            <button
              onClick={() => onReset(breaker.id)}
              disabled={loading === breaker.id}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100 transition-colors disabled:opacity-50"
            >
              {loading === breaker.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
              Reset Breaker
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ActionTerminationPage() {
  const [breakers, setBreakers] = useState([]);
  const [intercepts, setIntercepts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [breakerLoading, setBreakerLoading] = useState(null);
  const [showCreateBreaker, setShowCreateBreaker] = useState(false);
  const [createData, setCreateData] = useState({ name: '', agent_id: '', failure_threshold: 5 });
  const [createLoading, setCreateLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [breakersData, interceptsData] = await Promise.all([
        actionService.getBreakers(),
        actionService.getIntercepts(),
      ]);
      setBreakers(Array.isArray(breakersData) ? breakersData : []);
      setIntercepts(Array.isArray(interceptsData) ? interceptsData : []);
    } catch (e) {
      setError('Failed to load action termination data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleTrip = async (id) => {
    setBreakerLoading(id);
    try {
      await actionService.tripBreaker(id);
      loadData();
    } catch (e) {
      setError('Failed to trip breaker');
    } finally {
      setBreakerLoading(null);
    }
  };

  const handleReset = async (id) => {
    setBreakerLoading(id);
    try {
      await actionService.resetBreaker(id);
      loadData();
    } catch (e) {
      setError('Failed to reset breaker');
    } finally {
      setBreakerLoading(null);
    }
  };

  const handleCreateBreaker = async (e) => {
    e.preventDefault();
    setCreateLoading(true);
    try {
      await actionService.createCircuitBreaker(createData);
      setShowCreateBreaker(false);
      setCreateData({ name: '', agent_id: '', failure_threshold: 5 });
      loadData();
    } catch (e) {
      setError('Failed to create circuit breaker');
    } finally {
      setCreateLoading(false);
    }
  };

  const decisionBadge = (decision) => {
    const config = {
      allowed: { bg: 'bg-emerald-50 text-emerald-700', icon: CheckCircle },
      blocked: { bg: 'bg-red-50 text-red-700', icon: XCircle },
      escalated: { bg: 'bg-amber-50 text-amber-700', icon: AlertOctagon },
    };
    const c = config[decision] || config.allowed;
    const Icon = c.icon;
    return (
      <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-full', c.bg)}>
        <Icon className="w-3 h-3" />
        {(decision || 'allowed').charAt(0).toUpperCase() + (decision || 'allowed').slice(1)}
      </span>
    );
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-orange-50 rounded-xl">
            <Zap className="w-5 h-5 text-orange-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Action Termination</h1>
            <p className="text-sm text-slate-500">Circuit breakers and action intercept controls</p>
          </div>
        </div>
        <button
          onClick={() => setShowCreateBreaker(!showCreateBreaker)}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors shadow-sm"
        >
          <ShieldOff className="w-4 h-4" />
          New Breaker
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">&times;</button>
        </div>
      )}

      {/* Create Breaker Form */}
      {showCreateBreaker && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Create Circuit Breaker</h3>
          <form onSubmit={handleCreateBreaker} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={createData.name}
              onChange={(e) => setCreateData({ ...createData, name: e.target.value })}
              placeholder="Breaker name..."
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
              required
            />
            <input
              type="text"
              value={createData.agent_id}
              onChange={(e) => setCreateData({ ...createData, agent_id: e.target.value })}
              placeholder="Agent ID (optional)"
              className="w-40 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <input
              type="number"
              value={createData.failure_threshold}
              onChange={(e) => setCreateData({ ...createData, failure_threshold: parseInt(e.target.value) || 5 })}
              min="1"
              max="100"
              className="w-32 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
              placeholder="Threshold"
            />
            <button
              type="submit"
              disabled={createLoading}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              {createLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              Create
            </button>
          </form>
        </div>
      )}

      {/* Circuit Breakers */}
      <div>
        <h2 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <Activity className="w-4 h-4 text-slate-400" />
          Circuit Breakers
        </h2>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
          </div>
        ) : breakers.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
            <ShieldOff className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500 font-medium">No circuit breakers configured</p>
            <p className="text-xs text-slate-400 mt-1">Create a circuit breaker to protect agent actions</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {breakers.map((breaker) => (
              <BreakerCard
                key={breaker.id}
                breaker={breaker}
                onTrip={handleTrip}
                onReset={handleReset}
                loading={breakerLoading}
              />
            ))}
          </div>
        )}
      </div>

      {/* Intercept History */}
      <div>
        <h2 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <Zap className="w-4 h-4 text-slate-400" />
          Intercept History
        </h2>
        {intercepts.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
            <Activity className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500 font-medium">No intercepts recorded</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Agent</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Decision</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Reason</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {intercepts.slice(0, 20).map((intercept, idx) => (
                    <tr key={intercept.id || idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-sm text-slate-700 font-medium">{intercept.action || intercept.type || '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{intercept.agent_id || intercept.agent_name || '-'}</td>
                      <td className="px-4 py-3">{decisionBadge(intercept.decision || intercept.status)}</td>
                      <td className="px-4 py-3 text-sm text-slate-500 max-w-xs truncate">{intercept.reason || '-'}</td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {intercept.created_at ? new Date(intercept.created_at).toLocaleString() : intercept.timestamp ? new Date(intercept.timestamp).toLocaleString() : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
