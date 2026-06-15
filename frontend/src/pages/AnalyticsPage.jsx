import React, { useState, useEffect } from 'react';
import { DollarSign, Clock, AlertTriangle, Zap, TrendingUp, BarChart3 } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import Card from '../components/common/Card';
import costService from '../services/costService';
import alertService from '../services/alertService';

const COLORS = ['#4f46e5', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function AnalyticsPage() {
  const [tab, setTab] = useState('costs');
  const [costData, setCostData] = useState({ by_agent: [], by_model: [] });
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [costs, alertEvents] = await Promise.all([costService.getOverview(30), alertService.getEvents()]);
      setCostData(costs?.data || costs || { by_agent: [], by_model: [] });
      setAlerts(alertEvents?.data || alertEvents || []);
    } catch (e) { console.error('Failed to load analytics:', e); }
    setLoading(false);
  }

  const tabs = [
    { id: 'costs', label: 'Costs', icon: DollarSign },
    { id: 'performance', label: 'Performance', icon: Clock },
    { id: 'errors', label: 'Errors', icon: AlertTriangle },
    { id: 'tokens', label: 'Tokens', icon: Zap },
    { id: 'alerts', label: 'Alerts', icon: TrendingUp },
  ];

  const byAgent = costData.by_agent || [];
  const byModel = costData.by_model || [];
  const totalCost = byAgent.reduce((s, a) => s + (a.total_cost || 0), 0);
  const totalCalls = byAgent.reduce((s, a) => s + (a.total_calls || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Analytics</h1><p className="text-sm text-slate-500 mt-1">Monitor costs, performance, and alerts</p></div>
        <button onClick={loadData} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">Refresh</button>
      </div>
      <div className="flex gap-2 border-b border-slate-200">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab === t.id ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            <t.icon className="w-4 h-4" />{t.label}
          </button>
        ))}
      </div>
      {loading ? <div className="text-center py-12 text-slate-400">Loading analytics...</div> : (
        <>
          {tab === 'costs' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card title="Total Cost (30d)" icon={DollarSign} metric={`$${totalCost.toFixed(2)}`} loading={loading} />
                <Card title="Total API Calls" icon={BarChart3} metric={totalCalls} loading={loading} />
                <Card title="Active Alerts" icon={AlertTriangle} metric={alerts.filter(a => !a.acknowledged).length} loading={loading} />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">Cost by Agent</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={byAgent}>
                      <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="agent_id" tick={{ fontSize: 12 }} />
                      <YAxis /><Tooltip />
                      <Bar dataKey="total_cost" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">Cost by Model</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart><Pie data={byModel} cx="50%" cy="50%" outerRadius={100} dataKey="total_cost" label={({ model, percent }) => `${model} (${(percent * 100).toFixed(0)}%)`}>
                      {byModel.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie><Tooltip /></PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
          {tab === 'alerts' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200"><h3 className="font-semibold text-slate-900">Recent Alerts</h3></div>
              {alerts.length === 0 ? <div className="p-8 text-center text-slate-400">No alerts</div> : (
                <table className="w-full"><thead className="bg-slate-50"><tr><th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Severity</th><th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Message</th><th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Date</th><th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Status</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{alerts.map(a => (
                  <tr key={a.id} className="hover:bg-slate-50"><td className="px-6 py-4"><span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${a.severity === 'critical' ? 'bg-red-100 text-red-700' : a.severity === 'high' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>{a.severity}</span></td><td className="px-6 py-4 text-sm text-slate-900">{a.message}</td><td className="px-6 py-4 text-sm text-slate-500">{new Date(a.created_at).toLocaleDateString()}</td><td className="px-6 py-4">{a.acknowledged ? <span className="text-xs text-green-600">Acknowledged</span> : <button onClick={async () => { await alertService.acknowledge(a.id); loadData(); }} className="text-xs text-indigo-600 hover:underline">Acknowledge</button>}</td></tr>
                ))}</tbody></table>
              )}
            </div>
          )}
          {['performance', 'errors', 'tokens'].includes(tab) && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center"><p className="text-slate-400">Connect an LLM provider to see {tab} analytics</p></div>
          )}
        </>
      )}
    </div>
  );
}
