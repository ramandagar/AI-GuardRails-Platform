import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Save,
  X,
  Bot,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { agentService } from '../../services/agentService';

const availableTools = [
  { id: 'web_search', name: 'Web Search', description: 'Search the internet for information' },
  { id: 'code_execution', name: 'Code Execution', description: 'Execute code snippets' },
  { id: 'file_access', name: 'File Access', description: 'Read and write files' },
  { id: 'database', name: 'Database Query', description: 'Query databases' },
  { id: 'api_call', name: 'API Calls', description: 'Make external API requests' },
  { id: 'email', name: 'Email', description: 'Send and read emails' },
  { id: 'calendar', name: 'Calendar', description: 'Manage calendar events' },
  { id: 'image_gen', name: 'Image Generation', description: 'Generate images from prompts' },
];

export default function AgentForm({ agent: propAgent, isEdit = false }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(isEdit && !propAgent);
  const [error, setError] = useState(null);
  const [agent, setAgent] = useState(propAgent || null);
  const [form, setForm] = useState({
    name: propAgent?.name || '',
    description: propAgent?.description || '',
    system_prompt: propAgent?.system_prompt || propAgent?.config?.system_prompt || '',
    model: propAgent?.model || propAgent?.config?.model || 'deepseek-v4-flash',
    temperature: propAgent?.temperature || propAgent?.config?.temperature || 0.7,
    max_tokens: propAgent?.max_tokens || propAgent?.config?.max_tokens || 4096,
    tools: propAgent?.tools || propAgent?.config?.tools || [],
  });
  const [errors, setErrors] = useState({});

  // Fetch agent data when editing via URL param
  useEffect(() => {
    if (isEdit && id && !propAgent) {
      setFetching(true);
      agentService.getAgent(id)
        .then((data) => {
          const a = data?.data || data;
          setAgent(a);
          setForm({
            name: a.name || '',
            description: a.description || '',
            system_prompt: a.system_prompt || a.config?.system_prompt || '',
            model: a.model || a.config?.model || 'deepseek-v4-flash',
            temperature: a.temperature || a.config?.temperature || 0.7,
            max_tokens: a.max_tokens || a.config?.max_tokens || 4096,
            tools: a.tools || a.config?.tools || [],
          });
        })
        .catch((err) => setError(err.message))
        .finally(() => setFetching(false));
    }
  }, [isEdit, id, propAgent]);

  const validate = () => {
    const newErrors = {};
    if (!form.name.trim()) newErrors.name = 'Name is required';
    if (!form.description.trim()) newErrors.description = 'Description is required';
    if (!form.system_prompt.trim()) newErrors.system_prompt = 'System prompt is required';
    if (form.temperature < 0 || form.temperature > 2) newErrors.temperature = 'Must be between 0 and 2';
    if (form.max_tokens < 1 || form.max_tokens > 128000) newErrors.max_tokens = 'Must be between 1 and 128,000';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        system_prompt: form.system_prompt,
        model: form.model,
        temperature: Number(form.temperature),
        max_tokens: Number(form.max_tokens),
        tools: form.tools,
      };

      if (isEdit && (agent?.id || id)) {
        await agentService.updateAgent(agent?.id || id, payload);
      } else {
        await agentService.createAgent(payload);
      }
      navigate('/dashboard/agents');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  const toggleTool = (toolId) => {
    setForm((prev) => ({
      ...prev,
      tools: prev.tools.includes(toolId)
        ? prev.tools.filter((t) => t !== toolId)
        : [...prev.tools, toolId],
    }));
  };

  if (fetching) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
          <p className="text-sm text-slate-500">Loading agent data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isEdit ? 'Edit Agent' : 'Create New Agent'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isEdit ? 'Update your agent configuration' : 'Configure a new AI agent with guardrails'}
          </p>
        </div>
        <button
          onClick={() => navigate('/dashboard/agents')}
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
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Agent Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="e.g., Customer Support Bot"
              className={`w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500 transition-colors ${
                errors.name ? 'border-danger-300 bg-danger-50' : 'border-slate-300'
              }`}
            />
            {errors.name && <p className="text-xs text-danger-600 mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => handleChange('description', e.target.value)}
              placeholder="Brief description of what this agent does"
              className={`w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500 transition-colors ${
                errors.description ? 'border-danger-300 bg-danger-50' : 'border-slate-300'
              }`}
            />
            {errors.description && <p className="text-xs text-danger-600 mt-1">{errors.description}</p>}
          </div>
        </div>

        {/* System Prompt */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">System Prompt</h2>

          <div>
            <textarea
              value={form.system_prompt}
              onChange={(e) => handleChange('system_prompt', e.target.value)}
              placeholder="You are a helpful assistant that..."
              rows={8}
              className={`w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500 transition-colors font-mono ${
                errors.system_prompt ? 'border-danger-300 bg-danger-50' : 'border-slate-300'
              }`}
            />
            <div className="flex items-center justify-between mt-1">
              {errors.system_prompt ? (
                <p className="text-xs text-danger-600">{errors.system_prompt}</p>
              ) : (
                <span />
              )}
              <p className="text-xs text-slate-400">{form.system_prompt.length} characters</p>
            </div>
          </div>
        </div>

        {/* Model Config */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Model Configuration</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Model</label>
              <select
                value={form.model}
                onChange={(e) => handleChange('model', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500"
              >
                <optgroup label="DeepSeek (Recommended)">
                  <option value="deepseek-v4-flash">DeepSeek V4 Flash (Fast)</option>
                  <option value="deepseek-v4-pro">DeepSeek V4 Pro (Capable)</option>
                </optgroup>
                <optgroup label="OpenAI">
                  <option value="gpt-4">GPT-4</option>
                  <option value="gpt-4-turbo">GPT-4 Turbo</option>
                  <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
                </optgroup>
                <optgroup label="Anthropic">
                  <option value="claude-3-opus">Claude 3 Opus</option>
                  <option value="claude-3-sonnet">Claude 3 Sonnet</option>
                </optgroup>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Temperature: {form.temperature}
              </label>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={form.temperature}
                onChange={(e) => handleChange('temperature', parseFloat(e.target.value))}
                className="w-full mt-2 accent-primary-600"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                <span>Precise</span>
                <span>Creative</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Max Tokens</label>
              <input
                type="number"
                value={form.max_tokens}
                onChange={(e) => handleChange('max_tokens', parseInt(e.target.value) || 0)}
                min={1}
                max={128000}
                className={`w-full px-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500 ${
                  errors.max_tokens ? 'border-danger-300' : 'border-slate-300'
                }`}
              />
              {errors.max_tokens && <p className="text-xs text-danger-600 mt-1">{errors.max_tokens}</p>}
            </div>
          </div>
        </div>

        {/* Tools */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Available Tools</h2>
          <p className="text-sm text-slate-500">Select which tools this agent can use.</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {availableTools.map((tool) => {
              const selected = form.tools.includes(tool.id);
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => toggleTool(tool.id)}
                  className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-all ${
                    selected
                      ? 'border-primary-300 bg-primary-50 ring-1 ring-primary-200'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`w-4 h-4 mt-0.5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                      selected ? 'bg-primary-600 border-primary-600' : 'border-slate-300'
                    }`}
                  >
                    {selected && (
                      <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900">{tool.name}</p>
                    <p className="text-xs text-slate-500">{tool.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/dashboard/agents')}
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
            {loading ? 'Saving...' : isEdit ? 'Update Agent' : 'Create Agent'}
          </button>
        </div>
      </form>
    </div>
  );
}
