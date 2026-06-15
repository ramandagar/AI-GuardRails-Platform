import React, { useState, useEffect, useCallback } from 'react';
import { Database, Search, ShieldAlert, Plus, Trash2, AlertTriangle, CheckCircle, Loader2, Shield } from 'lucide-react';
import clsx from 'clsx';
import memoryService from '../services/memoryService';
import { agentService } from '../services/agentService';

function StatCard({ icon: Icon, label, value, color }) {
  const colors = {
    blue: 'text-blue-600 bg-blue-50',
    red: 'text-red-600 bg-red-50',
    green: 'text-emerald-600 bg-emerald-50',
    yellow: 'text-amber-600 bg-amber-50',
  };
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className={clsx('p-2 rounded-lg', colors[color] || colors.blue)}>
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <p className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">{label}</p>
        <p className="text-lg font-bold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

function MemoryTable({ memories, onScan, onQuarantine, scanning }) {
  if (!memories.length) {
    return (
      <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
        <Database className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <p className="text-sm text-slate-500 font-medium">No memories found</p>
        <p className="text-xs text-slate-400 mt-1">Write a memory to get started</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Content</th>
              <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Type</th>
              <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Trust Score</th>
              <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
              <th className="text-right px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {memories.map((mem, idx) => {
              const isQuarantined = mem.quarantined || (mem.trust_score != null && mem.trust_score < 0.3);
              const trustScore = mem.trust_score ?? 0.85;
              return (
                <tr
                  key={mem.id || idx}
                  className={clsx(
                    'hover:bg-slate-50 transition-colors',
                    isQuarantined && 'bg-red-50/60 border-l-2 border-l-red-400'
                  )}
                >
                  <td className="px-4 py-3">
                    <p className={clsx('text-sm max-w-md truncate', isQuarantined ? 'text-red-700' : 'text-slate-700')}>
                      {mem.content || mem.value || '-'}
                    </p>
                    {mem.metadata && (
                      <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {typeof mem.metadata === 'string' ? mem.metadata : JSON.stringify(mem.metadata)}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-600">
                      {mem.type || 'short_term'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={clsx('h-full rounded-full', trustScore >= 0.7 ? 'bg-emerald-500' : trustScore >= 0.4 ? 'bg-amber-500' : 'bg-red-500')}
                          style={{ width: `${trustScore * 100}%` }}
                        />
                      </div>
                      <span className="text-xs text-slate-600 font-medium">{(trustScore * 100).toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {isQuarantined ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-red-100 text-red-700">
                        <AlertTriangle className="w-3 h-3" />
                        Quarantined
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-emerald-100 text-emerald-700">
                        <CheckCircle className="w-3 h-3" />
                        Clean
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => onScan(mem.id || idx)}
                        disabled={scanning === (mem.id || idx)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors disabled:opacity-50"
                        title="Scan for threats"
                      >
                        {scanning === (mem.id || idx) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                      </button>
                      {!isQuarantined && (
                        <button
                          onClick={() => onQuarantine(mem.id || idx)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Quarantine memory"
                        >
                          <ShieldAlert className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function MemoryPage() {
  const [agents, setAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState('');
  const [memories, setMemories] = useState([]);
  const [stats, setStats] = useState({ total: 0, quarantined: 0, byType: {} });
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(null);
  const [showWriteForm, setShowWriteForm] = useState(false);
  const [writeData, setWriteData] = useState({ content: '', type: 'short_term' });
  const [writeLoading, setWriteLoading] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [error, setError] = useState(null);

  const loadAgents = useCallback(async () => {
    try {
      const data = await agentService.getAgents();
      const list = Array.isArray(data) ? data : [];
      setAgents(list);
      if (list.length > 0 && !selectedAgent) {
        setSelectedAgent(String(list[0].id));
      }
    } catch (e) {
      setError('Failed to load agents');
    }
  }, []);

  const loadMemories = useCallback(async (agentId) => {
    if (!agentId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await memoryService.getStats(agentId);
      setMemories(result.memories || []);
      setStats({ total: result.total, quarantined: result.quarantined, byType: result.byType });
    } catch (e) {
      setError('Failed to load memories');
      setMemories([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAgents(); }, [loadAgents]);
  useEffect(() => { if (selectedAgent) loadMemories(selectedAgent); }, [selectedAgent, loadMemories]);

  const handleWrite = async (e) => {
    e.preventDefault();
    if (!selectedAgent || !writeData.content.trim()) return;
    setWriteLoading(true);
    try {
      await memoryService.writeMemory(selectedAgent, writeData);
      setWriteData({ content: '', type: 'short_term' });
      setShowWriteForm(false);
      loadMemories(selectedAgent);
    } catch (e) {
      setError('Failed to write memory');
    } finally {
      setWriteLoading(false);
    }
  };

  const handleScan = async (memoryId) => {
    setScanning(memoryId);
    setScanResult(null);
    try {
      const result = await memoryService.scanMemory(selectedAgent, memoryId);
      setScanResult({ memoryId, ...result });
    } catch (e) {
      setScanResult({ memoryId, safe: false, threats: ['Scan failed'] });
    } finally {
      setScanning(null);
    }
  };

  const handleQuarantine = async (memoryId) => {
    try {
      await memoryService.quarantineMemory(selectedAgent, memoryId);
      loadMemories(selectedAgent);
    } catch (e) {
      setError('Failed to quarantine memory');
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-primary-50 rounded-xl">
            <Shield className="w-5 h-5 text-primary-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Memory Poison Shield</h1>
            <p className="text-sm text-slate-500">Monitor and protect agent memory from poisoning attacks</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          >
            <option value="">Select agent...</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <button
            onClick={() => setShowWriteForm(!showWriteForm)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Write Memory
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">&times;</button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Database} label="Total Memories" value={stats.total} color="blue" />
        <StatCard icon={ShieldAlert} label="Quarantined" value={stats.quarantined} color="red" />
        <StatCard icon={CheckCircle} label="Clean" value={stats.total - stats.quarantined} color="green" />
        <StatCard icon={Search} label="Memory Types" value={Object.keys(stats.byType).length} color="yellow" />
      </div>

      {/* Write Form */}
      {showWriteForm && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Write New Memory</h3>
          <form onSubmit={handleWrite} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={writeData.content}
              onChange={(e) => setWriteData({ ...writeData, content: e.target.value })}
              placeholder="Memory content..."
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              required
            />
            <select
              value={writeData.type}
              onChange={(e) => setWriteData({ ...writeData, type: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="short_term">Short Term</option>
              <option value="long_term">Long Term</option>
              <option value="episodic">Episodic</option>
              <option value="semantic">Semantic</option>
            </select>
            <button
              type="submit"
              disabled={writeLoading}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              {writeLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              Save
            </button>
          </form>
        </div>
      )}

      {/* Scan Result */}
      {scanResult && (
        <div className={clsx(
          'flex items-start gap-3 px-4 py-3 rounded-lg border',
          scanResult.safe ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'
        )}>
          {scanResult.safe ? <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" /> : <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />}
          <div>
            <p className={clsx('text-sm font-semibold', scanResult.safe ? 'text-emerald-700' : 'text-red-700')}>
              {scanResult.safe ? 'Memory Scan: Clean' : 'Memory Scan: Threats Detected'}
            </p>
            {scanResult.threats && scanResult.threats.length > 0 && (
              <ul className="mt-1 text-xs text-red-600 list-disc list-inside">
                {scanResult.threats.map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            )}
          </div>
          <button onClick={() => setScanResult(null)} className="ml-auto text-slate-400 hover:text-slate-600">&times;</button>
        </div>
      )}

      {/* Memory Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
        </div>
      ) : (
        <MemoryTable
          memories={memories}
          onScan={handleScan}
          onQuarantine={handleQuarantine}
          scanning={scanning}
        />
      )}
    </div>
  );
}
