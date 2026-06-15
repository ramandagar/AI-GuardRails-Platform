import React, { useState, useEffect, useCallback } from 'react';
import { GitBranch, Play, CheckCircle, XCircle, AlertTriangle, Loader2, ArrowRight, RotateCcw, Shield, Clock, ChevronDown, ChevronUp } from 'lucide-react';
import clsx from 'clsx';
import modelGateService from '../services/modelGateService';
import { agentService } from '../services/agentService';

function TestResultRow({ test }) {
  const isPassed = test.status === 'passed';
  return (
    <tr className="hover:bg-slate-50 transition-colors">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          {isPassed ? (
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          ) : (
            <XCircle className="w-4 h-4 text-red-500" />
          )}
          <span className="text-sm text-slate-700 font-medium">{test.name}</span>
        </div>
      </td>
      <td className="px-4 py-3">
        <span className={clsx('inline-flex px-2 py-0.5 text-xs font-semibold rounded-full', isPassed ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>
          {isPassed ? 'PASSED' : 'FAILED'}
        </span>
      </td>
      <td className="px-4 py-3 text-sm text-slate-500">{test.duration ? `${test.duration}ms` : '-'}</td>
    </tr>
  );
}

function DeploymentDecision({ decision }) {
  const config = {
    deploy: { icon: CheckCircle, bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', label: 'Approved for Deployment' },
    block: { icon: XCircle, bg: 'bg-red-50 border-red-200', text: 'text-red-700', label: 'Deployment Blocked' },
    rollback: { icon: RotateCcw, bg: 'bg-amber-50 border-amber-200', text: 'text-amber-700', label: 'Rollback Recommended' },
    pending: { icon: Clock, bg: 'bg-blue-50 border-blue-200', text: 'text-blue-700', label: 'Pending Review' },
  };
  const c = config[decision] || config.pending;
  const Icon = c.icon;

  return (
    <div className={clsx('flex items-center gap-3 px-4 py-3 rounded-lg border', c.bg)}>
      <Icon className={clsx('w-5 h-5', c.text)} />
      <div>
        <p className={clsx('text-sm font-semibold', c.text)}>{c.label}</p>
        <p className="text-xs text-slate-500 mt-0.5">Decision: {decision || 'pending'}</p>
      </div>
    </div>
  );
}

export default function ModelGatePage() {
  const [agents, setAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState('');
  const [history, setHistory] = useState([]);
  const [testResults, setTestResults] = useState(null);
  const [decision, setDecision] = useState('pending');
  const [loading, setLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [expandedVersion, setExpandedVersion] = useState(null);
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

  const loadHistory = useCallback(async () => {
    if (!selectedAgent) return;
    setLoading(true);
    try {
      const data = await modelGateService.getHistory({ agent_id: selectedAgent });
      setHistory(Array.isArray(data) ? data : []);
    } catch (e) {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [selectedAgent]);

  const loadDecision = useCallback(async () => {
    if (!selectedAgent) return;
    try {
      const data = await modelGateService.getDecision(selectedAgent);
      setDecision(data?.decision || 'pending');
    } catch {
      setDecision('pending');
    }
  }, [selectedAgent]);

  useEffect(() => { loadAgents(); }, [loadAgents]);
  useEffect(() => { if (selectedAgent) { loadHistory(); loadDecision(); } }, [selectedAgent, loadHistory, loadDecision]);

  const handleRunTests = async () => {
    setTestLoading(true);
    setTestResults(null);
    try {
      const result = await modelGateService.runTests({ agent_id: selectedAgent, version_id: 'latest' });
      setTestResults(result);
      if (result.failed > 0) {
        setDecision('block');
      } else {
        setDecision('deploy');
      }
    } catch (e) {
      setError('Failed to run regression tests');
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-cyan-50 rounded-xl">
            <GitBranch className="w-5 h-5 text-cyan-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Model Update Safety Gate</h1>
            <p className="text-sm text-slate-500">Regression testing and deployment safety for model updates</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="">Select agent...</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <button
            onClick={handleRunTests}
            disabled={testLoading || !selectedAgent}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors shadow-sm"
          >
            {testLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Run Regression Tests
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

      {/* Decision */}
      <DeploymentDecision decision={decision} />

      {/* Test Results */}
      {testResults && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">Regression Test Results</h3>
              <div className="flex items-center gap-4 text-xs">
                <span className="text-emerald-600 font-medium">{testResults.passed ?? 0} passed</span>
                <span className="text-red-600 font-medium">{testResults.failed ?? 0} failed</span>
                <span className="text-slate-400 font-medium">{testResults.skipped ?? 0} skipped</span>
              </div>
            </div>
          </div>
          {testResults.results && testResults.results.length > 0 ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left px-4 py-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Test</th>
                  <th className="text-left px-4 py-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="text-left px-4 py-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {testResults.results.map((test, idx) => (
                  <TestResultRow key={idx} test={test} />
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-sm text-slate-500">No detailed results available</div>
          )}
        </div>
      )}

      {/* Version History */}
      <div>
        <h2 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-400" />
          Version History
        </h2>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
            <GitBranch className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500 font-medium">No version history available</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Version</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Agent</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Decision</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Tests</th>
                    <th className="text-left px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((entry, idx) => (
                    <tr key={entry.id || idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3">
                        <span className="text-sm font-mono font-medium text-slate-700">{entry.version || `v${idx + 1}.0.0`}</span>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{entry.agent_name || entry.agent_id || '-'}</td>
                      <td className="px-4 py-3">
                        <span className={clsx('inline-flex px-2 py-0.5 text-xs font-semibold rounded-full',
                          entry.status === 'approved' ? 'bg-emerald-50 text-emerald-700' :
                          entry.status === 'rejected' ? 'bg-red-50 text-red-700' :
                          'bg-blue-50 text-blue-700'
                        )}>
                          {entry.status || 'pending'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-full',
                          entry.decision === 'deploy' ? 'bg-emerald-50 text-emerald-700' :
                          entry.decision === 'block' ? 'bg-red-50 text-red-700' :
                          entry.decision === 'rollback' ? 'bg-amber-50 text-amber-700' :
                          'bg-slate-50 text-slate-600'
                        )}>
                          {entry.decision === 'deploy' && <CheckCircle className="w-3 h-3" />}
                          {entry.decision === 'block' && <XCircle className="w-3 h-3" />}
                          {entry.decision === 'rollback' && <RotateCcw className="w-3 h-3" />}
                          {entry.decision || 'pending'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {entry.tests_passed != null ? `${entry.tests_passed}/${entry.tests_total}` : '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {entry.created_at ? new Date(entry.created_at).toLocaleString() : '-'}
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
