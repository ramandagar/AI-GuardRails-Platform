import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  PlayCircle,
  FlaskConical,
  Award,
  Plus,
  Shield,
  Zap,
  BarChart3,
  Activity,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import Card from '../common/Card';
import StatusBadge from '../common/StatusBadge';
import TrustGauge from '../common/TrustGauge';
import DataTable from '../common/DataTable';
import { agentService } from '../../services/agentService';
import { executionService } from '../../services/executionService';
import { trustService } from '../../services/trustService';
import { testService } from '../../services/testService';

const AGENT_COLORS = ['#4f46e5', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

export default function DashboardOverview() {
  const navigate = useNavigate();
  const [agents, setAgents] = useState([]);
  const [executions, setExecutions] = useState([]);
  const [trustScores, setTrustScores] = useState([]);
  const [testResultsData, setTestResultsData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  async function loadDashboardData() {
    setLoading(true);
    try {
      const [agentsRes, executionsRes, trustRes, testRes] = await Promise.allSettled([
        agentService.getAgents(),
        executionService.getExecutions({ limit: 10 }),
        trustService.getAllTrustScores(),
        testService.getTestResults({ limit: 100 }),
      ]);
      if (agentsRes.status === 'fulfilled') {
        const agentsData = agentsRes.value?.data || agentsRes.value || [];
        setAgents(Array.isArray(agentsData) ? agentsData : agentsData.agents || []);
      }
      if (executionsRes.status === 'fulfilled') {
        const execData = executionsRes.value?.data || executionsRes.value || [];
        setExecutions(Array.isArray(execData) ? execData : execData.executions || []);
      }
      if (trustRes.status === 'fulfilled') {
        const trustData = trustRes.value?.data || trustRes.value || [];
        setTrustScores(Array.isArray(trustData) ? trustData : trustData.scores || []);
      }
      if (testRes.status === 'fulfilled') {
        const tData = testRes.value?.data || testRes.value || [];
        setTestResultsData(Array.isArray(tData) ? tData : tData.results || []);
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }

  const activeAgents = agents.filter((a) => a.status === 'active').length;
  const recentExecutions = executions.slice(0, 10);
  const avgTrust = trustScores.length
    ? Math.round(trustScores.reduce((sum, s) => sum + (s.overall_score || s.score || 0), 0) / trustScores.length)
    : 0;
  const passedTests = executions.filter((e) => e.status === 'completed').length;

  // Agent status distribution
  const statusCounts = agents.reduce((acc, agent) => {
    const status = agent.status || 'draft';
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});
  const pieData = Object.entries(statusCounts).map(([name, value]) => ({ name, value }));

  // Guardrail activity - derived from executions
  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const guardrailActivity = (() => {
    const buckets = DAY_NAMES.map((d) => ({ day: d, triggers: 0, blocks: 0 }));
    executions.forEach((ex) => {
      if (!ex.created_at) return;
      const dow = new Date(ex.created_at).getDay();
      buckets[dow].triggers += ex.guardrails_triggered?.length || (ex.guardrails_triggered ? 1 : 0);
      buckets[dow].blocks += (ex.status === 'blocked' || ex.status === 'aborted') ? 1 : 0;
    });
    // Reorder Mon-Sun
    return [buckets[1], buckets[2], buckets[3], buckets[4], buckets[5], buckets[6], buckets[0]];
  })();
  const hasGuardrailData = guardrailActivity.some((d) => d.triggers > 0 || d.blocks > 0);

  // Test results - derived from real test results
  const testResults = (() => {
    if (!testResultsData.length) return [];
    const weekMap = {};
    testResultsData.forEach((r) => {
      if (!r.created_at) return;
      const d = new Date(r.created_at);
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - d.getDay());
      const key = weekStart.toISOString().slice(0, 10);
      if (!weekMap[key]) weekMap[key] = { name: key, passed: 0, failed: 0 };
      if (r.status === 'passed' || r.status === 'pass') weekMap[key].passed++;
      else weekMap[key].failed++;
    });
    const weeks = Object.values(weekMap).sort((a, b) => a.name.localeCompare(b.name));
    // Label as Week 1, Week 2, etc.
    return weeks.map((w, i) => ({ ...w, name: `Week ${i + 1}` }));
  })();
  const hasTestData = testResults.some((d) => d.passed > 0 || d.failed > 0);

  const executionColumns = [
    {
      header: 'Agent',
      accessor: 'agent_id',
      render: (row) => (
        <span className="font-medium text-slate-900">{row.agent_name || row.agent_id || '-'}</span>
      ),
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => <StatusBadge status={row.status} size="xs" />,
    },
    {
      header: 'Trust Score',
      accessor: 'trust_score',
      render: (row) => (
        <span className="font-medium">
          {row.trust_score != null ? `${row.trust_score}%` : '-'}
        </span>
      ),
    },
    {
      header: 'Steps',
      accessor: 'steps',
      render: (row) => (
        <span className="text-slate-600">{row.steps?.length || row.step_count || 0}</span>
      ),
    },
    {
      header: 'Date',
      accessor: 'created_at',
      render: (row) =>
        row.created_at
          ? new Date(row.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : '-',
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          title="Total Agents"
          icon={Bot}
          metric={agents.length}
          trend={8}
          trendLabel="vs last month"
          loading={loading}
        />
        <Card
          title="Active Sessions"
          icon={PlayCircle}
          metric={activeAgents}
          trend={12}
          trendLabel="currently running"
          loading={loading}
        />
        <Card
          title="Tests Passed"
          icon={FlaskConical}
          metric={passedTests}
          trend={5}
          trendLabel="pass rate 94%"
          loading={loading}
        />
        <Card
          title="Avg Trust Score"
          icon={Award}
          metric={avgTrust}
          trend={avgTrust >= 70 ? 3 : -2}
          trendLabel="across all agents"
          loading={loading}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Agent Status Pie */}
        <Card title="Agent Status" icon={Bot} className="col-span-1">
          {pieData.length > 0 ? (
            <div className="flex items-center justify-center h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={entry.name} fill={AGENT_COLORS[index % AGENT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex items-center justify-center h-48 text-sm text-slate-400">
              No agents yet
            </div>
          )}
          {pieData.length > 0 && (
            <div className="flex flex-wrap gap-3 mt-2">
              {pieData.map((entry, idx) => (
                <div key={entry.name} className="flex items-center gap-1.5">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: AGENT_COLORS[idx % AGENT_COLORS.length] }}
                  />
                  <span className="text-xs text-slate-600 capitalize">{entry.name} ({entry.value})</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Guardrail Activity */}
        <Card title="Guardrail Activity" icon={Shield} className="col-span-1">
          {hasGuardrailData ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={guardrailActivity} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="triggers" fill="#4f46e5" radius={[4, 4, 0, 0]} name="Triggers" />
                  <Bar dataKey="blocks" fill="#ef4444" radius={[4, 4, 0, 0]} name="Blocks" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex items-center justify-center h-56 text-sm text-slate-400">
              No guardrail activity yet
            </div>
          )}
        </Card>

        {/* Test Results */}
        <Card title="Test Results" icon={FlaskConical} className="col-span-1">
          {hasTestData ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={testResults} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="passed" fill="#22c55e" radius={[4, 4, 0, 0]} name="Passed" />
                  <Bar dataKey="failed" fill="#ef4444" radius={[4, 4, 0, 0]} name="Failed" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex items-center justify-center h-56 text-sm text-slate-400">
              No test results yet
            </div>
          )}
        </Card>
      </div>

      {/* Recent Executions */}
      <Card title="Recent Executions" icon={Activity}>
        <DataTable
          columns={executionColumns}
          data={recentExecutions}
          loading={loading}
          pagination={false}
          emptyTitle="No executions yet"
          emptyDescription="Run an agent to see execution history here."
          onRowClick={(row) => row.id && navigate(`/dashboard/executions/${row.id}`)}
        />
      </Card>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          onClick={() => navigate('/dashboard/agents')}
          className="flex items-center gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-primary-300 transition-all group"
        >
          <div className="flex items-center justify-center w-10 h-10 bg-primary-50 rounded-lg group-hover:bg-primary-100 transition-colors">
            <Plus className="w-5 h-5 text-primary-600" />
          </div>
          <div className="text-left">
            <p className="text-sm font-medium text-slate-900">Create Agent</p>
            <p className="text-xs text-slate-500">Set up a new AI agent</p>
          </div>
        </button>

        <button
          onClick={() => navigate('/dashboard/guardrails')}
          className="flex items-center gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-success-300 transition-all group"
        >
          <div className="flex items-center justify-center w-10 h-10 bg-success-50 rounded-lg group-hover:bg-success-100 transition-colors">
            <Shield className="w-5 h-5 text-success-600" />
          </div>
          <div className="text-left">
            <p className="text-sm font-medium text-slate-900">New Rule</p>
            <p className="text-xs text-slate-500">Add a guardrail rule</p>
          </div>
        </button>

        <button
          onClick={() => navigate('/dashboard/testing')}
          className="flex items-center gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-warning-300 transition-all group"
        >
          <div className="flex items-center justify-center w-10 h-10 bg-warning-50 rounded-lg group-hover:bg-warning-100 transition-colors">
            <Zap className="w-5 h-5 text-warning-600" />
          </div>
          <div className="text-left">
            <p className="text-sm font-medium text-slate-900">Run Tests</p>
            <p className="text-xs text-slate-500">Execute test scenarios</p>
          </div>
        </button>
      </div>
    </div>
  );
}
