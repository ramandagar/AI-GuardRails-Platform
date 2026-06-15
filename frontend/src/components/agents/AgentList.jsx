import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  Plus,
  Search,
  LayoutGrid,
  List,
  Filter,
  SortAsc,
} from 'lucide-react';
import clsx from 'clsx';
import StatusBadge from '../common/StatusBadge';
import TrustGauge from '../common/TrustGauge';
import EmptyState from '../common/EmptyState';
import { agentService } from '../../services/agentService';

export default function AgentList() {
  const navigate = useNavigate();
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('created_at');

  useEffect(() => {
    loadAgents();
  }, []);

  async function loadAgents() {
    setLoading(true);
    try {
      const res = await agentService.getAgents();
      const data = res?.data || res || [];
      setAgents(Array.isArray(data) ? data : data.agents || []);
    } catch (err) {
      console.error('Failed to load agents:', err);
    } finally {
      setLoading(false);
    }
  }

  const filteredAgents = agents
    .filter((agent) => {
      const matchesSearch =
        !search ||
        agent.name?.toLowerCase().includes(search.toLowerCase()) ||
        agent.description?.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === 'all' || agent.status === statusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'trust_score') return (b.trust_score || 0) - (a.trust_score || 0);
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Agents</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage and monitor your AI agents
          </p>
        </div>
        <button
          onClick={() => navigate('/dashboard/agents/new')}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Create Agent
        </button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agents..."
            className="bg-transparent text-sm text-slate-700 placeholder-slate-400 outline-none w-full"
          />
        </div>

        {/* Status Filter */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="inactive">Inactive</option>
        </select>

        {/* Sort */}
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="created_at">Newest First</option>
          <option value="name">Name A-Z</option>
          <option value="trust_score">Trust Score</option>
        </select>

        {/* View Toggle */}
        <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setViewMode('grid')}
            className={clsx(
              'p-2 transition-colors',
              viewMode === 'grid' ? 'bg-primary-50 text-primary-600' : 'text-slate-400 hover:text-slate-600'
            )}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={clsx(
              'p-2 transition-colors',
              viewMode === 'list' ? 'bg-primary-50 text-primary-600' : 'text-slate-400 hover:text-slate-600'
            )}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className={clsx(viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : 'space-y-3')}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="skeleton w-10 h-10 rounded-lg" />
                  <div className="flex-1">
                    <div className="skeleton h-4 w-32 mb-1" />
                    <div className="skeleton h-3 w-20" />
                  </div>
                </div>
                <div className="skeleton h-3 w-full" />
                <div className="skeleton h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredAgents.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200">
          <EmptyState
            title="No agents found"
            description={search || statusFilter !== 'all' ? 'Try adjusting your filters.' : 'Create your first AI agent to get started.'}
            icon={Bot}
            action={!search && statusFilter === 'all' ? () => navigate('/dashboard/agents/new') : undefined}
            actionLabel="Create Agent"
          />
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAgents.map((agent) => (
            <div
              key={agent.id}
              onClick={() => navigate(`/dashboard/agents/${agent.id}`)}
              className="bg-white rounded-xl border border-slate-200 p-5 card-hover cursor-pointer group"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-10 h-10 bg-primary-50 rounded-lg group-hover:bg-primary-100 transition-colors">
                    <Bot className="w-5 h-5 text-primary-600" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 group-hover:text-primary-700 transition-colors">
                      {agent.name}
                    </h3>
                    <StatusBadge status={agent.status} size="xs" />
                  </div>
                </div>
              </div>

              <p className="text-sm text-slate-500 line-clamp-2 mb-4">
                {agent.description || 'No description provided.'}
              </p>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div className="flex items-center gap-4 text-xs text-slate-500">
                  <span>{agent.tools?.length || 0} tools</span>
                  <span>{agent.execution_count || 0} runs</span>
                </div>
                {agent.trust_score != null && (
                  <TrustGauge score={agent.trust_score} size="sm" showLabel={false} />
                )}
              </div>

              {agent.last_run && (
                <p className="text-[10px] text-slate-400 mt-2">
                  Last run: {new Date(agent.last_run).toLocaleDateString()}
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredAgents.map((agent) => (
            <div
              key={agent.id}
              onClick={() => navigate(`/dashboard/agents/${agent.id}`)}
              className="flex items-center gap-4 bg-white rounded-xl border border-slate-200 p-4 card-hover cursor-pointer group"
            >
              <div className="flex items-center justify-center w-10 h-10 bg-primary-50 rounded-lg shrink-0">
                <Bot className="w-5 h-5 text-primary-600" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">{agent.name}</h3>
                  <StatusBadge status={agent.status} size="xs" />
                </div>
                <p className="text-sm text-slate-500 truncate">{agent.description || 'No description'}</p>
              </div>
              <div className="flex items-center gap-6 shrink-0">
                <span className="text-xs text-slate-500">{agent.tools?.length || 0} tools</span>
                <span className="text-xs text-slate-500">{agent.execution_count || 0} runs</span>
                {agent.trust_score != null && (
                  <span className="text-sm font-semibold text-slate-700">{agent.trust_score}%</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
