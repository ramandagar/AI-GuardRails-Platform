import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PlayCircle,
  Search,
  Clock,
  Shield,
  Award,
} from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import DataTable from '../common/DataTable';
import { executionService } from '../../services/executionService';

export default function ExecutionList() {
  const navigate = useNavigate();
  const [executions, setExecutions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ agent: 'all', status: 'all', search: '' });

  useEffect(() => {
    loadExecutions();
  }, []);

  async function loadExecutions() {
    setLoading(true);
    try {
      const res = await executionService.getExecutions();
      const data = res?.data || res || [];
      setExecutions(Array.isArray(data) ? data : data.executions || []);
    } catch (err) {
      console.error('Failed to load executions:', err);
    } finally {
      setLoading(false);
    }
  }

  const filtered = executions.filter((e) => {
    const matchSearch =
      !filters.search ||
      e.agent_name?.toLowerCase().includes(filters.search.toLowerCase()) ||
      e.agent_id?.toLowerCase().includes(filters.search.toLowerCase());
    const matchStatus = filters.status === 'all' || e.status === filters.status;
    const matchAgent = filters.agent === 'all' || e.agent_id === filters.agent;
    return matchSearch && matchStatus && matchAgent;
  });

  const uniqueAgents = [...new Set(executions.map((e) => e.agent_id).filter(Boolean))];

  const columns = [
    {
      header: 'Agent',
      accessor: 'agent_name',
      sortable: true,
      render: (row) => (
        <p className="font-medium text-slate-900">{row.agent_name || row.agent_id || 'Unknown'}</p>
      ),
    },
    {
      header: 'Status',
      accessor: 'status',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} size="sm" />,
    },
    {
      header: 'Steps',
      accessor: 'steps',
      render: (row) => (
        <span className="text-slate-600">{row.steps?.length || row.step_count || 0}</span>
      ),
    },
    {
      header: 'Guardrails',
      accessor: 'guardrails_triggered',
      render: (row) => {
        const count = row.guardrails_triggered || row.guardrail_results?.length || 0;
        return (
          <div className="flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-slate-400" />
            <span className={count > 0 ? 'text-warning-600 font-medium' : 'text-slate-500'}>{count}</span>
          </div>
        );
      },
    },
    {
      header: 'Trust Score',
      accessor: 'trust_score',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-1">
          <Award className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-medium">{row.trust_score != null ? `${row.trust_score}%` : '-'}</span>
        </div>
      ),
    },
    {
      header: 'Duration',
      accessor: 'duration',
      render: (row) => (
        <div className="flex items-center gap-1 text-slate-500">
          <Clock className="w-3.5 h-3.5" />
          <span>{row.duration ? `${row.duration}ms` : '-'}</span>
        </div>
      ),
    },
    {
      header: 'Timestamp',
      accessor: 'created_at',
      sortable: true,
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Executions</h1>
          <p className="text-sm text-slate-500 mt-1">
            View execution traces and guardrail evaluations
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
            placeholder="Search executions..."
            className="bg-transparent text-sm text-slate-700 placeholder-slate-400 outline-none w-full"
          />
        </div>

        <select
          value={filters.agent}
          onChange={(e) => setFilters((prev) => ({ ...prev, agent: e.target.value }))}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Agents</option>
          {uniqueAgents.map((aid) => (
            <option key={aid} value={aid}>
              {executions.find((e) => e.agent_id === aid)?.agent_name || aid}
            </option>
          ))}
        </select>

        <select
          value={filters.status}
          onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Status</option>
          <option value="running">Running</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="aborted">Aborted</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        loading={loading}
        emptyTitle="No executions found"
        emptyDescription="Run an agent to see execution traces here."
        emptyIcon={PlayCircle}
        onRowClick={(row) => row.id && navigate(`/dashboard/executions/${row.id}`)}
      />
    </div>
  );
}
