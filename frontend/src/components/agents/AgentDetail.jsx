import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Edit2,
  Trash2,
  Bot,
  Activity,
  FlaskConical,
  Award,
  Settings,
  AlertCircle,
} from 'lucide-react';
import clsx from 'clsx';
import StatusBadge from '../common/StatusBadge';
import TrustGauge from '../common/TrustGauge';
import DataTable from '../common/DataTable';
import Card from '../common/Card';
import { agentService } from '../../services/agentService';
import { executionService } from '../../services/executionService';

const tabs = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'executions', label: 'Executions', icon: Activity },
  { id: 'tests', label: 'Tests', icon: FlaskConical },
  { id: 'trust', label: 'Trust Score', icon: Award },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function AgentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [agent, setAgent] = useState(null);
  const [executions, setExecutions] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAgent();
  }, [id]);

  async function loadAgent() {
    setLoading(true);
    try {
      const data = await agentService.getAgent(id);
      setAgent(data?.data || data);
      try {
        const execRes = await executionService.getExecutions({ agent_id: id });
        const execData = execRes?.data || execRes || [];
        setExecutions(Array.isArray(execData) ? execData : execData.executions || []);
      } catch {}
    } catch (err) {
      console.error('Failed to load agent:', err);
    } finally {
      setLoading(false);
    }
  }

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this agent?')) return;
    try {
      await agentService.deleteAgent(id);
      navigate('/dashboard/agents');
    } catch (err) {
      console.error('Failed to delete agent:', err);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-40 w-full rounded-xl" />
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <AlertCircle className="w-12 h-12 text-slate-300 mb-4" />
        <p className="text-lg font-medium text-slate-600">Agent not found</p>
        <button
          onClick={() => navigate('/dashboard/agents')}
          className="mt-4 text-sm text-primary-600 hover:text-primary-700 font-medium"
        >
          Back to Agents
        </button>
      </div>
    );
  }

  const executionColumns = [
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => <StatusBadge status={row.status} size="xs" />,
    },
    {
      header: 'Steps',
      accessor: 'steps',
      render: (row) => row.steps?.length || row.step_count || 0,
    },
    {
      header: 'Trust Score',
      accessor: 'trust_score',
      render: (row) => (row.trust_score != null ? `${row.trust_score}%` : '-'),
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
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/dashboard/agents')}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-12 h-12 bg-primary-50 rounded-xl">
              <Bot className="w-6 h-6 text-primary-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{agent.name}</h1>
                <StatusBadge status={agent.status} size="sm" />
              </div>
              <p className="text-sm text-slate-500">{agent.description}</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(`/dashboard/agents/${id}/edit`)}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <Edit2 className="w-4 h-4" />
            Edit
          </button>
          <button
            onClick={handleDelete}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-danger-600 bg-white border border-danger-200 rounded-lg hover:bg-danger-50 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={clsx(
                  'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors',
                  activeTab === tab.id
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                )}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card title="Model" metric={agent.model || agent?.config?.model || 'N/A'} />
          <Card title="Temperature" metric={agent.temperature || agent?.config?.temperature || 'N/A'} />
          <Card title="Max Tokens" metric={(agent.max_tokens || agent?.config?.max_tokens || 0).toLocaleString()} />
          <Card title="Tools" metric={agent.tools?.length || 0} />
          <Card title="Executions" metric={agent.execution_count || executions.length} />
          <Card
            title="Trust Score"
            metric={agent.trust_score != null ? `${agent.trust_score}%` : 'N/A'}
          />
          {agent.system_prompt && (
            <div className="md:col-span-3 bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-medium text-slate-500 mb-2">System Prompt</h3>
              <pre className="text-sm text-slate-700 bg-slate-50 rounded-lg p-4 whitespace-pre-wrap font-mono">
                {agent.system_prompt}
              </pre>
            </div>
          )}
        </div>
      )}

      {activeTab === 'executions' && (
        <DataTable
          columns={executionColumns}
          data={executions}
          loading={false}
          emptyTitle="No executions yet"
          emptyDescription="This agent hasn't been executed yet."
          onRowClick={(row) => row.id && navigate(`/dashboard/executions/${row.id}`)}
        />
      )}

      {activeTab === 'tests' && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
          <FlaskConical className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-slate-500">
            Test scenarios for this agent will appear here.
          </p>
          <button
            onClick={() => navigate('/dashboard/testing')}
            className="mt-3 text-sm text-primary-600 hover:text-primary-700 font-medium"
          >
            Go to Testing Dashboard
          </button>
        </div>
      )}

      {activeTab === 'trust' && (
        <div className="flex flex-col items-center py-8">
          <TrustGauge score={agent.trust_score || 0} size="xl" />
          <p className="text-sm text-slate-500 mt-4">
            Trust score calculated based on guardrail compliance, test results, and execution history.
          </p>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Agent Settings</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between py-3 border-b border-slate-100">
              <div>
                <p className="text-sm font-medium text-slate-900">Agent ID</p>
                <p className="text-xs text-slate-500 font-mono">{agent.id}</p>
              </div>
            </div>
            <div className="flex items-center justify-between py-3 border-b border-slate-100">
              <div>
                <p className="text-sm font-medium text-slate-900">Created</p>
                <p className="text-xs text-slate-500">
                  {agent.created_at ? new Date(agent.created_at).toLocaleString() : 'N/A'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between py-3 border-b border-slate-100">
              <div>
                <p className="text-sm font-medium text-slate-900">Last Updated</p>
                <p className="text-xs text-slate-500">
                  {agent.updated_at ? new Date(agent.updated_at).toLocaleString() : 'N/A'}
                </p>
              </div>
            </div>
          </div>
          <div className="pt-4">
            <button
              onClick={handleDelete}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-danger-600 bg-danger-50 rounded-lg hover:bg-danger-100 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete Agent
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
