import React, { useState, useEffect } from 'react';
import { Server, ArrowRight, CheckCircle, XCircle, Flag, Globe } from 'lucide-react';
import deploymentService from '../services/deploymentService';
import featureFlagService from '../services/featureFlagService';

export default function DeploymentsPage() {
  const [tab, setTab] = useState('environments');
  const [envs, setEnvs] = useState([]);
  const [flags, setFlags] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [envRes, flagRes] = await Promise.all([deploymentService.listEnvironments(), featureFlagService.list()]);
      setEnvs(envRes?.data || envRes || []);
      setFlags(flagRes?.data || flagRes || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  }

  async function toggleFlag(flagId, enabled) {
    try {
      await featureFlagService.toggle(flagId, enabled);
      loadData();
    } catch (e) { console.error(e); }
  }

  if (loading) {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-40 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Deployments</h1>
        <p className="text-sm text-slate-500 mt-1">Manage environments and feature flags</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-0">
          {['environments', 'feature-flags'].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                tab === t
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {t === 'environments' ? <Globe className="w-4 h-4" /> : <Flag className="w-4 h-4" />}
              {t === 'environments' ? 'Environments' : 'Feature Flags'}
            </button>
          ))}
        </nav>
      </div>

      {/* Environments Tab */}
      {tab === 'environments' && (
        <div className="space-y-4">
          {envs.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
              <Server className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-500">No environments configured yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {envs.map((env) => (
                <div key={env.id} className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-slate-900">{env.name}</h3>
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full ${
                      env.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
                    }`}>{env.status || 'active'}</span>
                  </div>
                  <p className="text-sm text-slate-500 mb-3">{env.description || 'No description'}</p>
                  <div className="text-xs text-slate-400">
                    Created: {env.created_at ? new Date(env.created_at).toLocaleDateString() : 'N/A'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Feature Flags Tab */}
      {tab === 'feature-flags' && (
        <div className="space-y-4">
          {flags.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
              <Flag className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-500">No feature flags defined yet.</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Name</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Description</th>
                    <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Status</th>
                    <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Toggle</th>
                  </tr>
                </thead>
                <tbody>
                  {flags.map((flag) => (
                    <tr key={flag.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-medium text-slate-900">{flag.name}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{flag.description || '-'}</td>
                      <td className="px-4 py-3 text-center">
                        {flag.enabled ? (
                          <CheckCircle className="w-5 h-5 text-green-500 mx-auto" />
                        ) : (
                          <XCircle className="w-5 h-5 text-slate-300 mx-auto" />
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => toggleFlag(flag.id, !flag.enabled)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            flag.enabled ? 'bg-primary-600' : 'bg-slate-200'
                          }`}
                        >
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            flag.enabled ? 'translate-x-6' : 'translate-x-1'
                          }`} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
