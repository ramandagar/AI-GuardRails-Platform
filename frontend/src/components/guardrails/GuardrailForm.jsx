import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Save,
  X,
  Shield,
  AlertCircle,
  Plus,
  Trash2,
  Eye,
  Loader2,
} from 'lucide-react';
import clsx from 'clsx';
import { guardrailService } from '../../services/guardrailService';
import { agentService } from '../../services/agentService';

const ruleTypes = [
  { value: 'input', label: 'Input Validation', description: 'Validate user inputs before processing' },
  { value: 'output', label: 'Output Filtering', description: 'Filter and validate agent outputs' },
  { value: 'action', label: 'Action Control', description: 'Control and restrict agent actions' },
  { value: 'tool_call', label: 'Tool Call Monitoring', description: 'Monitor and restrict tool usage' },
  { value: 'resource_access', label: 'Resource Access', description: 'Control access to resources' },
];

const severityLevels = [
  { value: 'low', label: 'Low', color: 'bg-slate-100 text-slate-600 border-slate-200' },
  { value: 'medium', label: 'Medium', color: 'bg-warning-50 text-warning-700 border-warning-200' },
  { value: 'high', label: 'High', color: 'bg-orange-50 text-orange-700 border-orange-200' },
  { value: 'critical', label: 'Critical', color: 'bg-danger-50 text-danger-700 border-danger-200' },
];

const actions = [
  { value: 'allow', label: 'Allow', description: 'Allow the content through' },
  { value: 'block', label: 'Block', description: 'Block the content entirely' },
  { value: 'modify', label: 'Modify', description: 'Modify the content before passing through' },
  { value: 'flag', label: 'Flag', description: 'Flag for review but allow through' },
];

const operators = [
  'contains', 'not_contains', 'equals', 'not_equals',
  'starts_with', 'ends_with', 'regex', 'length_gt',
  'length_lt', 'length_equals',
];

export default function GuardrailForm({ guardrail: propGuardrail, isEdit = false, agents: propAgents = [] }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(isEdit && !propGuardrail);
  const [error, setError] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [agents, setAgents] = useState(propAgents);
  const [guardrail, setGuardrail] = useState(propGuardrail || null);
  const [form, setForm] = useState({
    name: propGuardrail?.name || '',
    description: propGuardrail?.description || '',
    type: propGuardrail?.type || 'input',
    severity: propGuardrail?.severity || 'medium',
    action: propGuardrail?.action || 'block',
    conditions: propGuardrail?.conditions || [{ field: '', operator: 'contains', value: '' }],
    modification_template: propGuardrail?.modification_template || '',
    agent_id: propGuardrail?.agent_id || '',
    enabled: propGuardrail?.enabled !== false,
  });
  const [errors, setErrors] = useState({});

  // Fetch guardrail + agents when editing via URL
  useEffect(() => {
    async function fetchData() {
      setFetching(true);
      try {
        const promises = [];
        if (isEdit && id && !propGuardrail) {
          promises.push(
            guardrailService.getGuardrail(id).then((data) => {
              const g = data?.data || data;
              setGuardrail(g);
              setForm({
                name: g.name || '',
                description: g.description || '',
                type: g.type || 'input',
                severity: g.severity || 'medium',
                action: g.action || 'block',
                conditions: g.condition ? (typeof g.condition === 'string' ? JSON.parse(g.condition) : g.condition) : [{ field: '', operator: 'contains', value: '' }],
                modification_template: g.modification_template || '',
                agent_id: g.agent_id || '',
                enabled: g.is_active !== false,
              });
            })
          );
        }
        if (propAgents.length === 0) {
          promises.push(
            agentService.getAgents().then((data) => {
              const a = data?.data || data || [];
              setAgents(Array.isArray(a) ? a : a.agents || []);
            })
          );
        }
        await Promise.all(promises);
      } catch (err) {
        setError(err.message);
      } finally {
        setFetching(false);
      }
    }
    if ((isEdit && id && !propGuardrail) || propAgents.length === 0) {
      fetchData();
    }
  }, [isEdit, id, propGuardrail, propAgents]);

  const validate = () => {
    const newErrors = {};
    if (!form.name.trim()) newErrors.name = 'Name is required';
    if (!form.description.trim()) newErrors.description = 'Description is required';
    if (!form.conditions.length) newErrors.conditions = 'At least one condition is required';
    form.conditions.forEach((c, i) => {
      if (!c.field) newErrors[`condition_${i}_field`] = 'Field is required';
      if (!c.value) newErrors[`condition_${i}_value`] = 'Value is required';
    });
    if (form.action === 'modify' && !form.modification_template.trim()) {
      newErrors.modification_template = 'Modification template is required when action is Modify';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setError(null);
    try {
      // Transform form data to match backend schema
      const payload = {
        name: form.name,
        description: form.description,
        type: form.type,
        severity: form.severity,
        action: form.action,
        modification_template: form.action === 'modify' ? form.modification_template : undefined,
        is_active: form.enabled,
        agent_id: form.agent_id || null,
        condition: form.conditions.length === 1
          ? { field: form.conditions[0].field, operator: form.conditions[0].operator, value: form.conditions[0].value }
          : form.conditions.reduce((acc, c) => {
              acc[c.field] = { [c.operator]: c.value };
              return acc;
            }, {}),
      };
      if (isEdit && (guardrail?.id || id)) {
        await guardrailService.updateGuardrail(guardrail?.id || id, payload);
      } else {
        await guardrailService.createGuardrail(payload);
      }
      navigate('/dashboard/guardrails');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const addCondition = () => {
    setForm((prev) => ({
      ...prev,
      conditions: [...prev.conditions, { field: '', operator: 'contains', value: '' }],
    }));
  };

  const removeCondition = (index) => {
    setForm((prev) => ({
      ...prev,
      conditions: prev.conditions.filter((_, i) => i !== index),
    }));
  };

  const updateCondition = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c, i) => (i === index ? { ...c, [field]: value } : c)),
    }));
  };

  if (fetching) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
          <p className="text-sm text-slate-500">Loading guardrail data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isEdit ? 'Edit Guardrail Rule' : 'Create New Rule'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isEdit ? 'Update the guardrail rule' : 'Define a new guardrail rule to protect your agents'}
          </p>
        </div>
        <button
          onClick={() => navigate('/dashboard/guardrails')}
          className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-danger-50 border border-danger-200 rounded-lg">
          <AlertCircle className="w-4 h-4 text-danger-500 shrink-0" />
          <p className="text-sm text-danger-700">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Basic Information</h2>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Rule Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="e.g., Block PII in Output"
              className={`w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500 ${
                errors.name ? 'border-danger-300' : 'border-slate-300'
              }`}
            />
            {errors.name && <p className="text-xs text-danger-600 mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => handleChange('description', e.target.value)}
              placeholder="Describe what this rule does..."
              rows={3}
              className={`w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500 ${
                errors.description ? 'border-danger-300' : 'border-slate-300'
              }`}
            />
            {errors.description && <p className="text-xs text-danger-600 mt-1">{errors.description}</p>}
          </div>
        </div>

        {/* Rule Configuration */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Rule Configuration</h2>

          {/* Type */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Rule Type</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ruleTypes.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => handleChange('type', t.value)}
                  className={clsx(
                    'p-3 rounded-lg border text-left transition-all',
                    form.type === t.value
                      ? 'border-primary-300 bg-primary-50 ring-1 ring-primary-200'
                      : 'border-slate-200 hover:border-slate-300'
                  )}
                >
                  <p className="text-sm font-medium text-slate-900">{t.label}</p>
                  <p className="text-xs text-slate-500">{t.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Severity */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Severity</label>
            <div className="flex gap-2">
              {severityLevels.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => handleChange('severity', s.value)}
                  className={clsx(
                    'px-3 py-2 rounded-lg border text-sm font-medium transition-all',
                    form.severity === s.value ? s.color + ' ring-1 ring-offset-1' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50',
                    form.severity === s.value && s.value === 'low' && 'ring-slate-300',
                    form.severity === s.value && s.value === 'medium' && 'ring-warning-300',
                    form.severity === s.value && s.value === 'high' && 'ring-orange-300',
                    form.severity === s.value && s.value === 'critical' && 'ring-danger-300'
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Conditions */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-slate-700">Conditions</label>
              <button
                type="button"
                onClick={addCondition}
                className="flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700 font-medium"
              >
                <Plus className="w-3 h-3" />
                Add Condition
              </button>
            </div>
            <div className="space-y-2">
              {form.conditions.map((condition, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={condition.field}
                    onChange={(e) => updateCondition(index, 'field', e.target.value)}
                    placeholder="Field (e.g., content)"
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  <select
                    value={condition.operator}
                    onChange={(e) => updateCondition(index, 'operator', e.target.value)}
                    className="px-2 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {operators.map((op) => (
                      <option key={op} value={op}>
                        {op.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={condition.value}
                    onChange={(e) => updateCondition(index, 'value', e.target.value)}
                    placeholder="Value"
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  {form.conditions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCondition(index)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {errors.conditions && <p className="text-xs text-danger-600 mt-1">{errors.conditions}</p>}
          </div>

          {/* Action */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Action</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {actions.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  onClick={() => handleChange('action', a.value)}
                  className={clsx(
                    'p-3 rounded-lg border text-center transition-all',
                    form.action === a.value
                      ? 'border-primary-300 bg-primary-50 ring-1 ring-primary-200'
                      : 'border-slate-200 hover:border-slate-300'
                  )}
                >
                  <p className="text-sm font-medium text-slate-900">{a.label}</p>
                  <p className="text-[10px] text-slate-500">{a.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Modification Template */}
          {form.action === 'modify' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Modification Template
              </label>
              <textarea
                value={form.modification_template}
                onChange={(e) => handleChange('modification_template', e.target.value)}
                placeholder="Enter the modification template. Use {{original}} for the original content."
                rows={3}
                className={`w-full px-3 py-2.5 border rounded-lg text-sm font-mono outline-none focus:ring-2 focus:ring-primary-500 ${
                  errors.modification_template ? 'border-danger-300' : 'border-slate-300'
                }`}
              />
              {errors.modification_template && (
                <p className="text-xs text-danger-600 mt-1">{errors.modification_template}</p>
              )}
            </div>
          )}

          {/* Agent Scope */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Agent Scope</label>
            <select
              value={form.agent_id}
              onChange={(e) => handleChange('agent_id', e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">Global (All Agents)</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Preview */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Rule Preview</h2>
            <button
              type="button"
              onClick={() => setShowPreview(!showPreview)}
              className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700"
            >
              <Eye className="w-4 h-4" />
              {showPreview ? 'Hide' : 'Show'} Preview
            </button>
          </div>

          {showPreview && (
            <div className="bg-slate-50 rounded-lg p-4 text-sm font-mono">
              <p className="text-slate-500 mb-2 text-xs font-sans font-medium">Rule Evaluation:</p>
              <pre className="text-slate-700 whitespace-pre-wrap">
{`IF (${form.conditions.map((c) => `${c.field || '?'} ${c.operator} "${c.value || '?'}"`).join(' AND ')})
THEN ${form.action.toUpperCase()}
SEVERITY: ${form.severity.toUpperCase()}
TYPE: ${form.type.toUpperCase()}
SCOPE: ${form.agent_id || 'GLOBAL'}`}
              </pre>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/dashboard/guardrails')}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Save className="w-4 h-4" />
            {loading ? 'Saving...' : isEdit ? 'Update Rule' : 'Create Rule'}
          </button>
        </div>
      </form>
    </div>
  );
}
