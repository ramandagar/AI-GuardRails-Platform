import React, { useState, useEffect, useCallback } from 'react';
import { Target, Plus, AlertTriangle, CheckCircle, Loader2, Search, Trash2, Shield, Edit2 } from 'lucide-react';
import clsx from 'clsx';
import purposeBindingService from '../services/purposeBindingService';
import { agentService } from '../services/agentService';

function StatCard({ icon: Icon, label, value, color }) {
  const colors = { blue: 'text-blue-600 bg-blue-50', red: 'text-red-600 bg-red-50', green: 'text-emerald-600 bg-emerald-50', yellow: 'text-amber-600 bg-amber-50' };
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className={clsx('p-2 rounded-lg', colors[color] || colors.blue)}><Icon className="w-4 h-4" /></div>
      <div>
        <p className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">{label}</p>
        <p className="text-lg font-bold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

function DriftBar({ score }) {
  const pct = Math.min(Math.max(score * 100, 0), 100);
  const color = pct < 20 ? 'bg-emerald-500' : pct < 50 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2">
      <div className="w-20 h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div className={clsx('h-full rounded-full', color)} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-slate-600 font-medium">{pct.toFixed(0)}%</span>
    </div>
  );
}

export default function PurposeBindingPage() {
  const [agents, setAgents] = useState([]);
  const [bindings, setBindings] = useState([]);
  const [violations, setViolations] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showCheckForm, setShowCheckForm] = useState(false);
  const [formData, setFormData] = useState({ purpose_statement: '', allowed_tools: '', allowed_domains: '' });
  const [checkData, setCheckData] = useState({ action_type: 'tool_call', action_target: '' });
  const [checkResult, setCheckResult] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAgents = useCallback(async () => {
    try {
      const data = await agentService.getAgents();
      setAgents(Array.isArray(data) ? data : []);
    } catch (e) { setError('Failed to load agents'); }
  }, []);

  const loadBindings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await purposeBindingService.getBindings();
      setBindings(Array.isArray(data) ? data : []);
    } catch (e) { setBindings([]); } finally { setLoading(false); }
  }, []);

  const loadViolations = useCallback(async (agentId) => {
    if (!agentId) { setViolations([]); return; }
    try {
      const data = await purposeBindingService.getViolations(agentId);
      setViolations(Array.isArray(data) ? data : []);
    } catch (e) { setViolations([]); }
  }, []);

  useEffect(() => { loadAgents(); loadBindings(); }, [loadAgents, loadBindings]);
  useEffect(() => { if (selectedAgent) loadViolations(selectedAgent); }, [selectedAgent, loadViolations]);

  const handleSetBinding = async (e) => {
    e.preventDefault();
    if (!selectedAgent || !formData.purpose_statement.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await purposeBindingService.setBinding({
        agent_id: selectedAgent,
        purpose_statement: formData.purpose_statement,
        allowed_tools: formData.allowed_tools.split(',').map(s => s.trim()).filter(Boolean),
        allowed_domains: formData.allowed_domains.split(',').map(s => s.trim()).filter(Boolean),
      });
      setFormData({ purpose_statement: '', allowed_tools: '', allowed_domains: '' });
      setShowForm(false);
      loadBindings();
    } catch (e) { setError(e.message); } finally { setSubmitting(false); }
  };

  const handleCheck = async (e) => {
    e.preventDefault();
    if (!selectedAgent) return;
    setSubmitting(true);
    setCheckResult(null);
    try {
      const result = await purposeBindingService.checkCompliance({
        agent_id: selectedAgent,
        action_type: checkData.action_type,
        action_target: checkData.action_target,
      });
      setCheckResult(result);
      if (!result.compliant) loadViolations(selectedAgent);
    } catch (e) { setError(e.message); } finally { setSubmitting(false); }
  };

  const handleDelete = async (agentId) => {
    if (!window.confirm('Delete this purpose binding?')) return;
    try {
      await purposeBindingService.deleteBinding(agentId);
      loadBindings();
    } catch (e) { setError(e.message); }
  };

  const getAgentName = (agentId) => agents.find(a => String(a.id) === String(agentId))?.name || agentId;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-primary-50 rounded-xl"><Target className="w-5 h-5 text-primary-600" /></div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Purpose Binding</h1>
            <p className="text-sm text-slate-500">Bind agents to their declared purpose and detect scope drift</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <select value={selectedAgent} onChange={(e) => setSelectedAgent(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500">
            <option value="">Select agent...</option>
            {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <button onClick={() => { setShowCheckForm(!showCheckForm); setShowForm(false); }}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
            <Search className="w-4 h-4" /> Check
          </button>
          <button onClick={() => { setShowForm(!showForm); setShowCheckForm(false); }}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 shadow-sm">
            <Plus className="w-4 h-4" /> Set Binding
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />{error}
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">&times;</button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Target} label="Bindings" value={bindings.length} color="blue" />
        <StatCard icon={AlertTriangle} label="Violations" value={violations.length} color="red" />
        <StatCard icon={Shield} label="High Drift" value={bindings.filter(b => b.drift_score > 0.5).length} color="yellow" />
        <StatCard icon={CheckCircle} label="Clean" value={bindings.filter(b => b.drift_score <= 0.2).length} color="green" />
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Set Purpose Binding</h3>
          <form onSubmit={handleSetBinding} className="space-y-3">
            <textarea value={formData.purpose_statement} onChange={(e) => setFormData({ ...formData, purpose_statement: e.target.value })}
              placeholder="Describe the agent's intended purpose..." rows={3}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500" required />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" value={formData.allowed_tools} onChange={(e) => setFormData({ ...formData, allowed_tools: e.target.value })}
                placeholder="Allowed tools (comma-separated)" className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500" />
              <input type="text" value={formData.allowed_domains} onChange={(e) => setFormData({ ...formData, allowed_domains: e.target.value })}
                placeholder="Allowed domains (comma-separated)" className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <button type="submit" disabled={submitting}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50">
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}Save Binding
            </button>
          </form>
        </div>
      )}

      {showCheckForm && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Check Compliance</h3>
          <form onSubmit={handleCheck} className="flex flex-col sm:flex-row gap-3">
            <select value={checkData.action_type} onChange={(e) => setCheckData({ ...checkData, action_type: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500">
              <option value="tool_call">Tool Call</option>
              <option value="url_access">URL Access</option>
              <option value="api_call">API Call</option>
              <option value="data_access">Data Access</option>
            </select>
            <input type="text" value={checkData.action_target} onChange={(e) => setCheckData({ ...checkData, action_target: e.target.value })}
              placeholder="Action target (e.g., tool name, URL)" className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500" />
            <button type="submit" disabled={submitting}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}Check
            </button>
          </form>
          {checkResult && (
            <div className={clsx('mt-3 flex items-start gap-3 px-4 py-3 rounded-lg border',
              checkResult.compliant ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200')}>
              {checkResult.compliant ? <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />}
              <div>
                <p className={clsx('text-sm font-semibold', checkResult.compliant ? 'text-emerald-700' : 'text-red-700')}>
                  {checkResult.compliant ? 'Action Compliant' : 'Purpose Violation Detected'}
                </p>
                {checkResult.violations && checkResult.violations.map((v, i) => <p key={i} className="text-xs text-red-600 mt-1">{v}</p>)}
                <p className="text-xs text-slate-500 mt-1">Drift: {((checkResult.drift_score || 0) * 100).toFixed(0)}%</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bindings Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary-500" /></div>
      ) : bindings.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
          <Target className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">No purpose bindings</p>
          <p className="text-xs text-slate-400 mt-1">Set a purpose binding to track agent scope drift</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Agent</th>
                  <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Purpose</th>
                  <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Tools</th>
                  <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Drift</th>
                  <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bindings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{getAgentName(b.agent_id)}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{b.purpose_statement}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(Array.isArray(b.allowed_tools) ? b.allowed_tools : []).slice(0, 3).map((t, i) => (
                          <span key={i} className="px-1.5 py-0.5 text-[10px] bg-slate-100 text-slate-600 rounded">{t}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3"><DriftBar score={b.drift_score || 0} /></td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => handleDelete(b.agent_id)} className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Violations */}
      {selectedAgent && violations.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-700">Recent Violations ({violations.length})</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {violations.map((v) => (
              <div key={v.id} className="px-4 py-3 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-slate-700">{v.reason}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{v.action_type} / {v.action_target} &mdash; drift: {((v.drift_score || 0) * 100).toFixed(0)}%</p>
                </div>
                <span className="text-[10px] text-slate-400 ml-auto shrink-0">{v.created_at}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
