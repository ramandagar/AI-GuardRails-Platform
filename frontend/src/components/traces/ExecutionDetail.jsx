import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Brain,
  Wrench,
  MessageSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Shield,
  Zap,
} from 'lucide-react';
import clsx from 'clsx';
import StatusBadge from '../common/StatusBadge';
import TrustGauge from '../common/TrustGauge';
import Card from '../common/Card';
import { executionService } from '../../services/executionService';

const stepTypeIcons = {
  thinking: Brain,
  tool_call: Wrench,
  output: MessageSquare,
  input: MessageSquare,
  decision: Zap,
};

const stepTypeColors = {
  thinking: 'bg-purple-100 text-purple-600',
  tool_call: 'bg-blue-100 text-blue-600',
  output: 'bg-green-100 text-green-600',
  input: 'bg-slate-100 text-slate-600',
  decision: 'bg-amber-100 text-amber-600',
};

function JsonBlock({ data, collapsed = false }) {
  const [isCollapsed, setIsCollapsed] = useState(collapsed);
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);

  return (
    <div className="relative">
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 mb-1"
      >
        {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        {isCollapsed ? 'Expand' : 'Collapse'}
      </button>
      {!isCollapsed && (
        <pre className="json-viewer text-xs max-h-48 overflow-y-auto">{text}</pre>
      )}
    </div>
  );
}

function GuardrailResultBadge({ result }) {
  if (!result) return null;

  const passed = result.action === 'allow' || result.passed === true;
  const blocked = result.action === 'block' || result.blocked === true;
  const flagged = result.action === 'flag' || result.flagged === true;
  const modified = result.action === 'modify';

  if (passed) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-success-50 rounded-md">
        <CheckCircle2 className="w-3.5 h-3.5 text-success-500" />
        <span className="text-xs font-medium text-success-700">Allowed</span>
        {result.rule_name && <span className="text-[10px] text-success-600">({result.rule_name})</span>}
      </div>
    );
  }

  if (blocked) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-danger-50 rounded-md">
        <XCircle className="w-3.5 h-3.5 text-danger-500" />
        <span className="text-xs font-medium text-danger-700">Blocked</span>
        {result.rule_name && <span className="text-[10px] text-danger-600">({result.rule_name})</span>}
      </div>
    );
  }

  if (flagged) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-warning-50 rounded-md">
        <AlertTriangle className="w-3.5 h-3.5 text-warning-500" />
        <span className="text-xs font-medium text-warning-700">Flagged</span>
        {result.rule_name && <span className="text-[10px] text-warning-600">({result.rule_name})</span>}
      </div>
    );
  }

  if (modified) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-primary-50 rounded-md">
        <Zap className="w-3.5 h-3.5 text-primary-500" />
        <span className="text-xs font-medium text-primary-700">Modified</span>
        {result.rule_name && <span className="text-[10px] text-primary-600">({result.rule_name})</span>}
      </div>
    );
  }

  return null;
}

export default function ExecutionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [execution, setExecution] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expandedSteps, setExpandedSteps] = useState({});

  useEffect(() => {
    loadExecution();
  }, [id]);

  async function loadExecution() {
    setLoading(true);
    try {
      const data = await executionService.getExecution(id);
      setExecution(data?.data || data);
    } catch (err) {
      console.error('Failed to load execution:', err);
    } finally {
      setLoading(false);
    }
  }

  const toggleStep = (index) => {
    setExpandedSteps((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!execution) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-lg font-medium text-slate-600">Execution not found</p>
        <button
          onClick={() => navigate('/dashboard/executions')}
          className="mt-4 text-sm text-primary-600 hover:text-primary-700 font-medium"
        >
          Back to Executions
        </button>
      </div>
    );
  }

  const steps = execution.steps || [];
  const guardrailResults = steps.flatMap((s) => s.guardrail_results || s.guardrails || []);
  const passedGuardrails = guardrailResults.filter(
    (r) => r.action === 'allow' || r.passed === true
  ).length;
  const blockedGuardrails = guardrailResults.filter(
    (r) => r.action === 'block' || r.blocked === true
  ).length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/dashboard/executions')}
          className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Execution Trace</h1>
            <StatusBadge status={execution.status} size="sm" />
          </div>
          <p className="text-sm text-slate-500">
            {execution.agent_name || execution.agent_id || 'Unknown Agent'} &middot;{' '}
            {execution.created_at ? new Date(execution.created_at).toLocaleString() : 'N/A'}
          </p>
        </div>
        {execution.trust_score != null && (
          <TrustGauge score={execution.trust_score} size="sm" />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Main Timeline */}
        <div className="lg:col-span-3 space-y-4">
          {/* Input */}
          {execution.input && (
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Input</h3>
              <pre className="json-viewer text-sm">
                {typeof execution.input === 'string' ? execution.input : JSON.stringify(execution.input, null, 2)}
              </pre>
            </div>
          )}

          {/* Steps Timeline */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">
              Execution Steps ({steps.length})
            </h3>

            {steps.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">No steps recorded.</p>
            ) : (
              <div className="space-y-0">
                {steps.map((step, index) => {
                  const type = step.type || 'output';
                  const Icon = stepTypeIcons[type] || MessageSquare;
                  const colorClass = stepTypeColors[type] || 'bg-slate-100 text-slate-600';
                  const isExpanded = expandedSteps[index] !== false;
                  const guardResult = step.guardrail_results || step.guardrails || [];

                  return (
                    <div key={index} className="trace-step trace-step-active">
                      <div
                        className="flex items-center gap-3 cursor-pointer group"
                        onClick={() => toggleStep(index)}
                      >
                        <div className={clsx('flex items-center justify-center w-8 h-8 rounded-lg shrink-0', colorClass)}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-400 font-mono">Step {index + 1}</span>
                            <span className="text-sm font-medium text-slate-900 capitalize">
                              {type.replace(/_/g, ' ')}
                            </span>
                            {step.duration && (
                              <span className="text-xs text-slate-400">{step.duration}ms</span>
                            )}
                          </div>
                          {step.content && (
                            <p className="text-sm text-slate-600 truncate mt-0.5">
                              {typeof step.content === 'string'
                                ? step.content.substring(0, 120)
                                : JSON.stringify(step.content).substring(0, 120)}
                            </p>
                          )}
                          {step.tool_name && (
                            <p className="text-xs text-blue-600 font-medium mt-0.5">
                              Tool: {step.tool_name}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {guardResult.map((gr, gi) => (
                            <GuardrailResultBadge key={gi} result={gr} />
                          ))}
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-3 ml-11 space-y-2">
                          {step.content && (
                            <div>
                              <p className="text-xs font-medium text-slate-500 mb-1">Content</p>
                              <JsonBlock data={step.content} collapsed={String(step.content).length > 200} />
                            </div>
                          )}
                          {step.tool_input && (
                            <div>
                              <p className="text-xs font-medium text-slate-500 mb-1">Tool Input</p>
                              <JsonBlock data={step.tool_input} collapsed />
                            </div>
                          )}
                          {step.tool_output && (
                            <div>
                              <p className="text-xs font-medium text-slate-500 mb-1">Tool Output</p>
                              <JsonBlock data={step.tool_output} collapsed />
                            </div>
                          )}
                          {guardResult.length > 0 && (
                            <div>
                              <p className="text-xs font-medium text-slate-500 mb-1">Guardrail Results</p>
                              {guardResult.map((gr, gi) => (
                                <div key={gi} className="mb-1">
                                  <GuardrailResultBadge result={gr} />
                                  {gr.reason && (
                                    <p className="text-xs text-slate-500 ml-5 mt-0.5">{gr.reason}</p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Output */}
          {execution.output && (
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Output</h3>
              <pre className="json-viewer text-sm">
                {typeof execution.output === 'string' ? execution.output : JSON.stringify(execution.output, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <Card title="Session Stats">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Status</span>
                <StatusBadge status={execution.status} size="xs" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Steps</span>
                <span className="text-sm font-medium text-slate-900">{steps.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Duration</span>
                <span className="text-sm font-medium text-slate-900">
                  {execution.duration ? `${execution.duration}ms` : '-'}
                </span>
              </div>
              {execution.trust_score != null && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Trust Score</span>
                  <span className="text-sm font-semibold text-slate-900">{execution.trust_score}%</span>
                </div>
              )}
            </div>
          </Card>

          <Card title="Guardrail Summary" icon={Shield}>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Total Checks</span>
                <span className="text-sm font-medium text-slate-900">{guardrailResults.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-success-600">Passed</span>
                <span className="text-sm font-medium text-success-600">{passedGuardrails}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-danger-600">Blocked</span>
                <span className="text-sm font-medium text-danger-600">{blockedGuardrails}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
