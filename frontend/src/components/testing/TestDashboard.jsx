import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FlaskConical,
  Plus,
  Play,
  CheckCircle2,
  BarChart3,
  Zap,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import Card from '../common/Card';
import StatusBadge from '../common/StatusBadge';
import DataTable from '../common/DataTable';
import { testService } from '../../services/testService';

export default function TestDashboard() {
  const navigate = useNavigate();
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [runningAll, setRunningAll] = useState(false);

  useEffect(() => {
    loadScenarios();
  }, []);

  async function loadScenarios() {
    setLoading(true);
    try {
      const res = await testService.getScenarios();
      const data = res?.data || res || [];
      setScenarios(Array.isArray(data) ? data : data.scenarios || []);
    } catch (err) {
      console.error('Failed to load scenarios:', err);
    } finally {
      setLoading(false);
    }
  }

  const handleRunScenario = async (id) => {
    try {
      await testService.runScenario(id);
      loadScenarios();
    } catch (err) {
      console.error('Failed to run scenario:', err);
    }
  };

  const handleRunAll = async () => {
    setRunningAll(true);
    try {
      const firstAgent = scenarios.find((s) => s.agent_id);
      if (firstAgent) {
        await testService.runAllTests(firstAgent.agent_id);
        loadScenarios();
      }
    } catch (err) {
      console.error('Failed to run all tests:', err);
    } finally {
      setRunningAll(false);
    }
  };

  const passed = scenarios.filter((s) => s.last_result?.status === 'passed' || s.status === 'passed').length;
  const failed = scenarios.filter((s) => s.last_result?.status === 'failed' || s.status === 'failed').length;
  const pending = scenarios.filter((s) => !s.last_result && s.status !== 'passed' && s.status !== 'failed').length;
  const passRate = scenarios.length > 0 ? Math.round((passed / scenarios.length) * 100) : 0;
  const categories = [...new Set(scenarios.map((s) => s.category).filter(Boolean))];

  const pieData = [
    { name: 'Passed', value: passed, color: '#22c55e' },
    { name: 'Failed', value: failed, color: '#ef4444' },
    { name: 'Pending', value: pending, color: '#94a3b8' },
  ].filter((d) => d.value > 0);

  const columns = [
    {
      header: 'Scenario',
      accessor: 'name',
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500 truncate max-w-xs">{row.description}</p>
        </div>
      ),
    },
    {
      header: 'Category',
      accessor: 'category',
      render: (row) => (
        <span className="px-2 py-1 text-xs font-medium bg-slate-100 text-slate-600 rounded-md">
          {row.category || 'General'}
        </span>
      ),
    },
    {
      header: 'Severity',
      accessor: 'severity',
      render: (row) => <StatusBadge status={row.severity || 'medium'} size="xs" />,
    },
    {
      header: 'Last Result',
      accessor: 'last_result',
      render: (row) => {
        const status = row.last_result?.status || row.status;
        if (!status) return <span className="text-xs text-slate-400">Not run</span>;
        return <StatusBadge status={status} size="xs" />;
      },
    },
    {
      header: 'Score',
      accessor: 'score',
      render: (row) => {
        const score = row.last_result?.score || row.score;
        return score != null ? (
          <span className="text-sm font-medium text-slate-900">{score}%</span>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        );
      },
    },
    {
      header: '',
      accessor: 'actions',
      render: (row) => (
        <button
          onClick={(e) => { e.stopPropagation(); handleRunScenario(row.id); }}
          className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-primary-600 bg-primary-50 rounded-md hover:bg-primary-100 transition-colors"
        >
          <Play className="w-3 h-3" />
          Run
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Testing</h1>
          <p className="text-sm text-slate-500 mt-1">Manage and run test scenarios for your agents</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRunAll}
            disabled={runningAll || scenarios.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-primary-700 bg-primary-50 border border-primary-200 rounded-lg hover:bg-primary-100 transition-colors disabled:opacity-60"
          >
            <Zap className="w-4 h-4" />
            {runningAll ? 'Running...' : 'Run All'}
          </button>
          <button
            onClick={() => navigate('/testing/scenarios/new')}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Scenario
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card title="Total Scenarios" icon={FlaskConical} metric={scenarios.length} loading={loading} />
        <Card title="Pass Rate" icon={CheckCircle2} metric={`${passRate}%`} loading={loading} />
        <Card title="Avg Score" icon={BarChart3} metric={scenarios.length ? `${Math.round(scenarios.reduce((sum, s) => sum + (s.last_result?.score || s.score || 0), 0) / scenarios.length)}%` : '0%'} loading={loading} />
        <Card title="Categories" icon={BarChart3} metric={categories.length} loading={loading} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card title="Results Distribution" className="col-span-1">
          {pieData.length > 0 ? (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} paddingAngle={4} dataKey="value">
                    {pieData.map((entry) => (<Cell key={entry.name} fill={entry.color} />))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex justify-center gap-4 -mt-2">
                {pieData.map((d) => (
                  <div key={d.name} className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                    <span className="text-xs text-slate-600">{d.name} ({d.value})</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-48 text-sm text-slate-400">No results yet</div>
          )}
        </Card>

        <Card title="Test Scenarios" className="lg:col-span-2">
          <DataTable
            columns={columns}
            data={scenarios}
            loading={loading}
            pagination={true}
            pageSize={5}
            emptyTitle="No test scenarios"
            emptyDescription="Create your first test scenario."
            emptyIcon={FlaskConical}
            onRowClick={() => {}}
          />
        </Card>
      </div>
    </div>
  );
}
