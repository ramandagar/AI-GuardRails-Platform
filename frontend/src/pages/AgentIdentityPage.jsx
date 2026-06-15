import React, { useState, useEffect, useCallback } from 'react';
import { Fingerprint, Plus, RefreshCw, Ban, Loader2, AlertTriangle, Key, Shield, UserCheck, UserX, Clock } from 'lucide-react';
import clsx from 'clsx';
import agentIdentityService from '../services/agentIdentityService';
import StatusBadge from '../components/common/StatusBadge';
import Modal from '../components/common/Modal';

function IdentityCard({ identity, onRotate, onRevoke, onSuspend, rotating }) {
  const statusColors = {
    active: 'border-l-emerald-500',
    suspended: 'border-l-amber-500',
    revoked: 'border-l-red-500',
  };
  const trustScore = identity.trust_score ?? 0.5;
  const trustColor = trustScore >= 0.7 ? 'text-emerald-600' : trustScore >= 0.4 ? 'text-amber-600' : 'text-red-600';
  const status = identity.status || 'active';

  return (
    <div className={clsx('bg-white rounded-xl border border-slate-200 shadow-sm border-l-4 overflow-hidden', statusColors[status] || 'border-l-slate-300')}>
      <div className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className={clsx('p-2 rounded-lg', status === 'active' ? 'bg-emerald-50' : status === 'suspended' ? 'bg-amber-50' : 'bg-red-50')}>
              <Fingerprint className={clsx('w-5 h-5', status === 'active' ? 'text-emerald-600' : status === 'suspended' ? 'text-amber-600' : 'text-red-600')} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{identity.name || `Agent ${identity.id}`}</h3>
              <p className="text-xs text-slate-400 mt-0.5">ID: {identity.id}</p>
            </div>
          </div>
          <StatusBadge status={status} size="xs" />
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="px-3 py-2 bg-slate-50 rounded-lg">
            <p className="text-[10px] uppercase font-semibold text-slate-400">Trust Score</p>
            <p className={clsx('text-lg font-bold', trustColor)}>{(trustScore * 100).toFixed(0)}%</p>
          </div>
          <div className="px-3 py-2 bg-slate-50 rounded-lg">
            <p className="text-[10px] uppercase font-semibold text-slate-400">Created</p>
            <p className="text-sm font-medium text-slate-700">
              {identity.created_at ? new Date(identity.created_at).toLocaleDateString() : 'N/A'}
            </p>
          </div>
        </div>

        {identity.credentials && (
          <div className="px-3 py-2 bg-slate-50 rounded-lg mb-3">
            <p className="text-[10px] uppercase font-semibold text-slate-400">API Key</p>
            <p className="text-xs font-mono text-slate-600 truncate">
              {identity.credentials.api_key ? `${identity.credentials.api_key.slice(0, 12)}...` : '••••••••'}
            </p>
          </div>
        )}

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
          {status === 'active' && (
            <>
              <button
                onClick={() => onRotate(identity.id)}
                disabled={rotating === identity.id}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors disabled:opacity-50"
              >
                {rotating === identity.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                Rotate Key
              </button>
              <button
                onClick={() => onSuspend(identity.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors"
              >
                <Clock className="w-3 h-3" />
                Suspend
              </button>
            </>
          )}
          {status !== 'revoked' && (
            <button
              onClick={() => onRevoke(identity.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
            >
              <Ban className="w-3 h-3" />
              Revoke
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AgentIdentityPage() {
  const [identities, setIdentities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rotating, setRotating] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createData, setCreateData] = useState({ name: '', trust_score: 0.5 });
  const [createLoading, setCreateLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadIdentities = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await agentIdentityService.listIdentities();
      setIdentities(Array.isArray(data) ? data : []);
    } catch (e) {
      setError('Failed to load identities');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadIdentities(); }, [loadIdentities]);

  const handleRotate = async (agentId) => {
    setRotating(agentId);
    try {
      await agentIdentityService.rotateCredentials(agentId);
      loadIdentities();
    } catch (e) {
      setError('Failed to rotate credentials');
    } finally {
      setRotating(null);
    }
  };

  const handleRevoke = async (agentId) => {
    if (!window.confirm('Revoke this identity? This cannot be undone.')) return;
    try {
      await agentIdentityService.revokeIdentity(agentId);
      loadIdentities();
    } catch (e) {
      setError('Failed to revoke identity');
    }
  };

  const handleSuspend = async (agentId) => {
    try {
      await agentIdentityService.suspendIdentity(agentId);
      loadIdentities();
    } catch (e) {
      setError('Failed to suspend identity');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateLoading(true);
    try {
      await agentIdentityService.createIdentity(createData);
      setShowCreate(false);
      setCreateData({ name: '', trust_score: 0.5 });
      loadIdentities();
    } catch (e) {
      setError('Failed to create identity');
    } finally {
      setCreateLoading(false);
    }
  };

  const activeCount = identities.filter(i => (i.status || 'active') === 'active').length;
  const suspendedCount = identities.filter(i => i.status === 'suspended').length;
  const revokedCount = identities.filter(i => i.status === 'revoked').length;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 rounded-xl">
            <Fingerprint className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Agent Identity Management</h1>
            <p className="text-sm text-slate-500">Manage agent credentials, trust scores, and identity lifecycle</p>
          </div>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Create Identity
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

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-2 bg-blue-50 rounded-lg"><Shield className="w-4 h-4 text-blue-600" /></div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400">Total</p>
            <p className="text-lg font-bold text-slate-900">{identities.length}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-2 bg-emerald-50 rounded-lg"><UserCheck className="w-4 h-4 text-emerald-600" /></div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400">Active</p>
            <p className="text-lg font-bold text-slate-900">{activeCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-2 bg-amber-50 rounded-lg"><Clock className="w-4 h-4 text-amber-600" /></div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400">Suspended</p>
            <p className="text-lg font-bold text-slate-900">{suspendedCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
          <div className="p-2 bg-red-50 rounded-lg"><UserX className="w-4 h-4 text-red-600" /></div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400">Revoked</p>
            <p className="text-lg font-bold text-slate-900">{revokedCount}</p>
          </div>
        </div>
      </div>

      {/* Create Modal */}
      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="Create Agent Identity" size="md">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Agent Name</label>
            <input
              type="text"
              value={createData.name}
              onChange={(e) => setCreateData({ ...createData, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
              placeholder="Enter agent name..."
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Initial Trust Score: {(createData.trust_score * 100).toFixed(0)}%</label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={createData.trust_score}
              onChange={(e) => setCreateData({ ...createData, trust_score: parseFloat(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors">
              Cancel
            </button>
            <button
              type="submit"
              disabled={createLoading}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              {createLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              Create
            </button>
          </div>
        </form>
      </Modal>

      {/* Identity Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
        </div>
      ) : identities.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200">
          <Fingerprint className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">No agent identities found</p>
          <p className="text-xs text-slate-400 mt-1">Create an identity to get started</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {identities.map((identity) => (
            <IdentityCard
              key={identity.id}
              identity={identity}
              onRotate={handleRotate}
              onRevoke={handleRevoke}
              onSuspend={handleSuspend}
              rotating={rotating}
            />
          ))}
        </div>
      )}
    </div>
  );
}
