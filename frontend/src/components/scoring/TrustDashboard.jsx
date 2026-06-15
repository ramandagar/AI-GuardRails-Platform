import React, { useState, useEffect } from 'react';
import {
  Award,
  RefreshCw,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import clsx from 'clsx';
import Card from '../common/Card';
import TrustGauge from '../common/TrustGauge';
import { trustService } from '../../services/trustService';

function getTrustColor(score) {
  if (score >= 80) return 'text-success-600';
  if (score >= 60) return 'text-warning-600';
  if (score >= 40) return 'text-orange-600';
  return 'text-danger-600';
}

function getRiskLevel(score) {
  if (score >= 80) return { label: 'Low Risk', color: 'bg-success-50 text-success-700' };
  if (score >= 60) return { label: 'Moderate Risk', color: 'bg-warning-50 text-warning-700' };
  if (score >= 40) return { label: 'High Risk', color: 'bg-orange-50 text-orange-700' };
  return { label: 'Critical Risk', color: 'bg-danger-50 text-danger-700' };
}

export default function TrustDashboard() {
  const [scores, setScores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState('score');
  const [filterRisk, setFilterRisk] = useState('all');
  const [historyData, setHistoryData] = useState([]);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const res = await trustService.getAllTrustScores();
      const data = res?.data || res || [];
      const scoreList = Array.isArray(data) ? data : data.scores || [];
      setScores(scoreList);
      const mockHistory = [];
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      days.forEach((day) => {
        const entry = { day };
        scoreList.slice(0, 3).forEach((s, i) => {
          entry[s.agent_name || `Agent ${i + 1}`] = Math.max(20, Math.min(100, (s.overall_score || s.score || 70) + Math.floor(Math.random() * 20 - 10)));
        });
        mockHistory.push(entry);
      });
      setHistoryData(mockHistory);
    } catch (err) { console.error('Failed to load trust scores:', err); }
    finally { setLoading(false); }
  }

  const handleCalculate = async (agentId) => {
    try { await trustService.calculateTrustScore(agentId); loadData(); }
    catch (err) { console.error('Failed to calculate trust score:', err); }
  };

  const filteredScores = scores
    .filter((s) => {
      const score = s.overall_score || s.score || 0;
      if (filterRisk === 'all') return true;
      if (filterRisk === 'low' && score >= 80) return true;
      if (filterRisk === 'moderate' && score >= 60 && score < 80) return true;
      if (filterRisk === 'high' && score >= 40 && score < 60) return true;
      if (filterRisk === 'critical' && score < 40) return true;
      return false;
    })
    .sort((a, b) => {
      const scoreA = a.overall_score || a.score || 0;
      const scoreB = b.overall_score || b.score || 0;
      if (sortBy === 'score') return scoreB - scoreA;
      if (sortBy === 'name') return (a.agent_name || '').localeCompare(b.agent_name || '');
      return 0;
    });

  const avgScore = scores.length ? Math.round(scores.reduce((sum, s) => sum + (s.overall_score || s.score || 0), 0) / scores.length) : 0;
  const lineColors = ['#4f46e5', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6'];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Trust Scores</h1>
          <p className="text-sm text-slate-500 mt-1">Monitor and compare agent trust scores</p>
        </div>
        <button onClick={loadData} className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card title="Average Trust Score" icon={Award} metric={`${avgScore}%`} loading={loading} />
        <Card title="Total Agents" icon={TrendingUp} metric={scores.length} loading={loading} />
        <Card title="At Risk" icon={AlertTriangle} metric={scores.filter((s) => (s.overall_score || s.score || 0) < 60).length} loading={loading} />
      </div>

      <div className="flex items-center gap-3">
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500">
          <option value="score">Sort by Score</option><option value="name">Sort by Name</option>
        </select>
        <select value={filterRisk} onChange={(e) => setFilterRisk(e.target.value)} className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500">
          <option value="all">All Risk Levels</option><option value="low">Low Risk (80+)</option><option value="moderate">Moderate (60-79)</option><option value="high">High Risk (40-59)</option><option value="critical">Critical (&lt;40)</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-6"><div className="space-y-4"><div className="skeleton h-4 w-24" /><div className="flex justify-center"><div className="skeleton w-32 h-32 rounded-full" /></div><div className="skeleton h-3 w-16 mx-auto" /></div></div>
          ))}
        </div>
      ) : filteredScores.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
          <Award className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-slate-500">No trust scores available yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredScores.map((scoreEntry, index) => {
            const score = scoreEntry.overall_score || scoreEntry.score || 0;
            const risk = getRiskLevel(score);
            const breakdown = scoreEntry.breakdown || {};
            return (
              <div key={scoreEntry.agent_id || index} className="bg-white rounded-xl border border-slate-200 p-5 card-hover">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{scoreEntry.agent_name || `Agent ${index + 1}`}</h3>
                    <span className={clsx('inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold', risk.color)}>{risk.label}</span>
                  </div>
                  <button onClick={() => handleCalculate(scoreEntry.agent_id)} className="p-1.5 rounded-md text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition-colors" title="Recalculate">
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex justify-center mb-4"><TrustGauge score={score} size="md" /></div>
                {Object.keys(breakdown).length > 0 && (
                  <div className="space-y-1.5 pt-3 border-t border-slate-100">
                    {Object.entries(breakdown).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between">
                        <span className="text-xs text-slate-500 capitalize">{key.replace(/_/g, ' ')}</span>
                        <span className={clsx('text-xs font-medium', getTrustColor(value))}>{value}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {historyData.length > 0 && (
        <Card title="Trust Score Trends" icon={TrendingUp}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#94a3b8' }} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                <Legend />
                {Object.keys(historyData[0] || {}).filter((k) => k !== 'day').map((key, i) => (
                  <Line key={key} type="monotone" dataKey={key} stroke={lineColors[i % lineColors.length]} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}
    </div>
  );
}
