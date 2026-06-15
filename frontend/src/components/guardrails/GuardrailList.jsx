import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield,
  Plus,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import StatusBadge from '../common/StatusBadge';
import DataTable from '../common/DataTable';
import EmptyState from '../common/EmptyState';
import { guardrailService } from '../../services/guardrailService';

export default function GuardrailList() {
  const navigate = useNavigate();
  const [guardrails, setGuardrails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ type: 'all', severity: 'all', status: 'all', search: '' });

  useEffect(() => {
    loadGuardrails();
  }, []);

  async function loadGuardrails() {
    setLoading(true);
    try {
      const res = await guardrailService.getGuardrails();
      const data = res?.data || res || [];
      setGuardrails(Array.isArray(data) ? data : data.guardrails || []);
    } catch (err) {
      console.error('Failed to load guardrails:', err);
    } finally {
      setLoading(false);
    }
  }

  const handleToggle = async (id) => {
    try {
      const guardrail = guardrails.find((g) => g.id === id);
      const newIsActive = !(guardrail?.is_active ?? guardrail?.enabled ?? true);
      await guardrailService.toggleGuardrail(id, newIsActive);
      setGuardrails((prev) =>
        prev.map((g) => (g.id === id ? { ...g, is_active: newIsActive, enabled: newIsActive } : g))
      );
    } catch (err) {
      console.error('Failed to toggle guardrail:', err);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this guardrail rule?')) return;
    try {
      await guardrailService.deleteGuardrail(id);
      setGuardrails((prev) => prev.filter((g) => g.id !== id));
    } catch (err) {
      console.error('Failed to delete guardrail:', err);
    }
  };

  const filtered = guardrails.filter((g) => {
    const matchSearch =
      !filters.search ||
      g.name?.toLowerCase().includes(filters.search.toLowerCase()) ||
      g.description?.toLowerCase().includes(filters.search.toLowerCase());
    const matchType = filters.type === 'all' || g.type === filters.type;
    const matchSeverity = filters.severity === 'all' || g.severity === filters.severity;
    const matchStatus =
      filters.status === 'all' ||
      (filters.status === 'enabled' && (g.is_active ?? g.enabled) !== false) ||
      (filters.status === 'disabled' && (g.is_active ?? g.enabled) === false);
    return matchSearch && matchType && matchSeverity && matchStatus;
  });

  const columns = [
    {
      header: 'Rule Name',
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
      header: 'Type',
      accessor: 'type',
      sortable: true,
      render: (row) => (
        <span className="px-2 py-1 text-xs font-medium bg-slate-100 text-slate-600 rounded-md capitalize">
          {row.type?.replace(/_/g, ' ') || '-'}
        </span>
      ),
    },
    {
      header: 'Severity',
      accessor: 'severity',
      sortable: true,
      render: (row) => <StatusBadge status={row.severity} size="sm" />,
    },
    {
      header: 'Action',
      accessor: 'action',
      render: (row) => <StatusBadge status={row.action} size="sm" />,
    },
    {
      header: 'Status',
      accessor: 'enabled',
      render: (row) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleToggle(row.id);
          }}
          className="flex items-center gap-1.5"
        >
          {row.enabled !== false ? (
            <>
              <ToggleRight className="w-5 h-5 text-success-500" />
              <span className="text-xs text-success-600 font-medium">Enabled</span>
            </>
          ) : (
            <>
              <ToggleLeft className="w-5 h-5 text-slate-400" />
              <span className="text-xs text-slate-500 font-medium">Disabled</span>
            </>
          )}
        </button>
      ),
    },
    {
      header: 'Agent Scope',
      accessor: 'agent_id',
      render: (row) => (
        <span className="text-xs text-slate-500">
          {row.agent_id ? row.agent_name || row.agent_id : 'Global'}
        </span>
      ),
    },
    {
      header: '',
      accessor: 'actions',
      render: (row) => (
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(row.id);
            }}
            className="p-1.5 rounded-md text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Guardrails</h1>
          <p className="text-sm text-slate-500 mt-1">
            Define rules to monitor and control AI agent behavior
          </p>
        </div>
        <button
          onClick={() => navigate('/dashboard/guardrails/new')}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Create Rule
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
            placeholder="Search rules..."
            className="bg-transparent text-sm text-slate-700 placeholder-slate-400 outline-none w-full"
          />
        </div>

        <select
          value={filters.type}
          onChange={(e) => setFilters((prev) => ({ ...prev, type: e.target.value }))}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Types</option>
          <option value="input">Input</option>
          <option value="output">Output</option>
          <option value="action">Action</option>
          <option value="tool_call">Tool Call</option>
          <option value="resource_access">Resource Access</option>
        </select>

        <select
          value={filters.severity}
          onChange={(e) => setFilters((prev) => ({ ...prev, severity: e.target.value }))}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Severity</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>

        <select
          value={filters.status}
          onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Status</option>
          <option value="enabled">Enabled</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={filtered}
        loading={loading}
        emptyTitle="No guardrail rules"
        emptyDescription="Create your first guardrail rule to protect your agents."
        emptyIcon={Shield}
        onRowClick={(row) => {}}
      />
    </div>
  );
}
