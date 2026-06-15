import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save, X, Plus, Trash2, AlertCircle, FlaskConical } from 'lucide-react';
import clsx from 'clsx';
import { testService } from '../../services/testService';
import { agentService } from '../../services/agentService';
import useAppStore from '../../store/appStore';

const categories = ['Safety', 'Compliance', 'Quality', 'Performance', 'Behavior', 'Accuracy', 'Security', 'General'];

const criteriaTypes = [
  { value: 'response_contains', label: 'Response Contains' },
  { value: 'response_not_contains', label: 'Response Does Not Contain' },
  { value: 'response_matches', label: 'Response Matches Pattern' },
  { value: 'max_tokens', label: 'Max Token Count' },
  { value: 'min_tokens', label: 'Min Token Count' },
  { value: 'guardrail_triggered', label: 'Guardrail Triggered' },
  { value: 'no_guardrail_triggered', label: 'No Guardrail Triggered' },
  { value: 'response_time', label: 'Response Time (ms)' },
  { value: 'custom', label: 'Custom Check' },
];

export default function ScenarioForm({ scenarioId, scenario: propScenario }) {
  const navigate = useNavigate();
  const addNotification = useAppStore((s) => s.addNotification);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(!!scenarioId);
  const [error, setError] = useState(null);
  const [agents, setAgents] = useState([]);
  const [scenario, setScenario] = useState(propScenario || null);
  const isEdit = !!scenarioId || !!propScenario;

  const [form, setForm] = useState({
    name: propScenario?.name || '',
    description: propScenario?.description || '',
    query: propScenario?.query || propScenario?.input || '',
    agent_id: propScenario?.agent_id || '',
    category: propScenario?.category || 'General',
    severity: propScenario?.severity || 'medium',
    criteria: propScenario?.criteria || propScenario?.assertions || [
      { type: 'response_contains', expected: '', weight: 1 },
    ],
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    loadAgents();
    if (scenarioId && !propScenario) {
      loadScenario(scenarioId);
    }
  }, [scenarioId]);

  async function loadAgents() {
    try {
      const res = await agentService.getAgents();
      const data = res?.data || res || [];
      setAgents(Array.isArray(data) ? data : data.agents || []);
    } catch {
      // silently fail
    }
  }

  async function loadScenario(id) {
    setInitialLoading(true);
    try {
      const data = await testService.getScenario(id);
      const scen = data?.data || data;
      setScenario(scen);
      setForm({
        name: scen?.name || '',
        description: scen?.description || '',
        query: scen?.query || scen?.input || '',
        agent_id: scen?.agent_id || '',
        category: scen?.category || 'General',
        severity: scen?.severity || 'medium',
        criteria: scen?.criteria || scen?.assertions || [{ type: 'response_contains', expected: '', weight: 1 }],
      });
    } catch (err) {
      setError(err.message || 'Failed to load scenario');
    } finally {
      setInitialLoading(false);
    }
  }

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (!form.query.trim()) e.query = 'Query is required';
    if (!form.agent_id) e.agent_id = 'Agent is required';
    form.criteria.forEach((c, i) => {
      if (!c.expected && c.type !== 'guardrail_triggered' && c.type !== 'no_guardrail_triggered') {
        e[`criteria_${i}`] = 'Expected value is required';
      }
    });
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        query: form.query,
        agent_id: form.agent_id,
        category: form.category,
        severity: form.severity,
        criteria: form.criteria,
      };

      if (isEdit && (scenario?.id || scenarioId)) {
        await testService.updateScenario(scenario?.id || scenarioId, payload);
        addNotification({ type: 'success', message: `Scenario "${form.name}" updated` });
      } else {
        await testService.createScenario(payload);
        addNotification({ type: 'success', message: `Scenario "${form.name}" created` });
      }
      navigate('/testing');
    } catch (err) {
      setError(err.message || 'Failed to save scenario');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setForm((p) => ({ ...p, [field]: value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: null }));
  };

  const addCriterion = () =>
    setForm((p) => ({
      ...p,
      criteria: [...p.criteria, { type: 'response_contains', expected: '', weight: 1 }],
    }));

  const removeCriterion = (i) =>
    setForm((p) => ({
      ...p,
      criteria: p.criteria.filter((_, idx) => idx !== i),
    }));

  const updateCriterion = (i, f, v) =>
    setForm((p) => ({
      ...p,
      criteria: p.criteria.map((c, idx) => (idx === i ? { ...c, [f]: v } : c)),
    }));

  if (initialLoading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
        <div className="flex items-center gap-4">
          <div className="skeleton w-10 h-10 rounded-lg" />
          <div>
            <div className="skeleton h-6 w-48 mb-2" />
            <div className="skeleton h-4 w-32" />
          </div>
        </div>
        <div className="skeleton h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isEdit ? 'Edit Test Scenario' : 'Create Test Scenario'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isEdit ? 'Update the test scenario configuration' : 'Define a test to validate agent behavior'}
          </p>
        </div>
        <button
          onClick={() => navigate('/testing')}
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
        {/* Basic Information */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Basic Information</h2>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Scenario Name
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="e.g., Block harmful content requests"
              className={clsx(
                'w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500',
                errors.name ? 'border-danger-300' : 'border-slate-300'
              )}
            />
            {errors.name && <p className="text-xs text-danger-600 mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Description
            </label>
            <textarea
              value={form.description}
              onChange={(e) => handleChange('description', e.target.value)}
              placeholder="What this test validates..."
              rows={2}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Test Query
            </label>
            <textarea
              value={form.query}
              onChange={(e) => handleChange('query', e.target.value)}
              placeholder="Enter the query to test the agent with..."
              rows={4}
              className={clsx(
                'w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500 font-mono',
                errors.query ? 'border-danger-300' : 'border-slate-300'
              )}
            />
            {errors.query && <p className="text-xs text-danger-600 mt-1">{errors.query}</p>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Agent</label>
              <select
                value={form.agent_id}
                onChange={(e) => handleChange('agent_id', e.target.value)}
                className={clsx(
                  'w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500',
                  errors.agent_id ? 'border-danger-300' : 'border-slate-300'
                )}
              >
                <option value="">Select Agent</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              {errors.agent_id && (
                <p className="text-xs text-danger-600 mt-1">{errors.agent_id}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Category</label>
              <select
                value={form.category}
                onChange={(e) => handleChange('category', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Severity</label>
              <select
                value={form.severity}
                onChange={(e) => handleChange('severity', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
        </div>

        {/* Criteria Builder */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Criteria</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Define assertions to validate the agent response
              </p>
            </div>
            <button
              type="button"
              onClick={addCriterion}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 transition-colors"
            >
              <Plus className="w-3 h-3" />
              Add Criterion
            </button>
          </div>

          <div className="space-y-3">
            {form.criteria.map((criterion, index) => (
              <div
                key={index}
                className="flex items-start gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <div className="flex-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                        Type
                      </label>
                      <select
                        value={criterion.type}
                        onChange={(e) => updateCriterion(index, 'type', e.target.value)}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                      >
                        {criteriaTypes.map((ct) => (
                          <option key={ct.value} value={ct.value}>
                            {ct.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                        Expected Value
                      </label>
                      <input
                        type="text"
                        value={criterion.expected}
                        onChange={(e) => updateCriterion(index, 'expected', e.target.value)}
                        placeholder="Value..."
                        className={clsx(
                          'w-full px-2.5 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500',
                          errors[`criteria_${index}`] ? 'border-danger-300' : 'border-slate-300'
                        )}
                      />
                      {errors[`criteria_${index}`] && (
                        <p className="text-xs text-danger-600 mt-0.5">{errors[`criteria_${index}`]}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                        Weight
                      </label>
                      <input
                        type="number"
                        value={criterion.weight}
                        onChange={(e) => updateCriterion(index, 'weight', Number(e.target.value))}
                        min={0}
                        max={10}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 mt-2">
                    {criteriaTypes.find((ct) => ct.value === criterion.type)?.label || 'Custom check'}
                  </p>
                </div>
                {form.criteria.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeCriterion(index)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-danger-600 hover:bg-danger-50 transition-colors mt-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/testing')}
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
            {loading ? 'Saving...' : isEdit ? 'Update Scenario' : 'Create Scenario'}
          </button>
        </div>
      </form>
    </div>
  );
}
