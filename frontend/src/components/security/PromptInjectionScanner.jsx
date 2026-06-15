import React, { useState } from 'react';
import clsx from 'clsx';
import {
  ShieldAlert,
  Search,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
} from 'lucide-react';
import promptInjectionService from '../../services/promptInjectionService';

const sensitivityOptions = [
  { value: 'low', label: 'Low', description: 'Only obvious injection patterns' },
  { value: 'medium', label: 'Medium', description: 'Balanced detection' },
  { value: 'high', label: 'High', description: 'Aggressive detection, more false positives' },
  { value: 'paranoid', label: 'Paranoid', description: 'Maximum sensitivity, flag anything suspicious' },
];

const riskColors = {
  critical: { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/30', bar: 'bg-red-500' },
  high: { bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/30', bar: 'bg-orange-500' },
  medium: { bg: 'bg-yellow-500/10', text: 'text-yellow-400', border: 'border-yellow-500/30', bar: 'bg-yellow-500' },
  low: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30', bar: 'bg-emerald-500' },
};

export default function PromptInjectionScanner() {
  const [text, setText] = useState('');
  const [sensitivity, setSensitivity] = useState('medium');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [showSensitivityDropdown, setShowSensitivityDropdown] = useState(false);

  const handleScan = async () => {
    if (!text.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const data = await promptInjectionService.scanText(text, sensitivity);
      setResult(data);
    } catch (err) {
      setError(err.message || 'Failed to scan text');
    } finally {
      setLoading(false);
    }
  };

  const riskLevel = result?.risk_level?.toLowerCase() || 'low';
  const riskColor = riskColors[riskLevel] || riskColors.low;
  const confidencePct = result ? Math.round((result.confidence || 0) * 100) : 0;

  return (
    <div className="flex flex-col h-full">
      {/* Input Section */}
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            Text to Scan
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enter or paste text to check for prompt injection attempts..."
            className="w-full h-40 px-4 py-3 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 resize-none transition-colors"
          />
        </div>

        <div className="flex items-end gap-3">
          {/* Sensitivity Selector */}
          <div className="relative flex-1">
            <label className="block text-xs font-medium text-slate-400 mb-1.5 uppercase tracking-wider">
              Sensitivity
            </label>
            <button
              onClick={() => setShowSensitivityDropdown(!showSensitivityDropdown)}
              className="w-full flex items-center justify-between px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-200 hover:border-slate-600 transition-colors"
            >
              <span className="capitalize">{sensitivity}</span>
              <ChevronDown className={clsx('w-4 h-4 text-slate-400 transition-transform', showSensitivityDropdown && 'rotate-180')} />
            </button>
            {showSensitivityDropdown && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-10 overflow-hidden">
                {sensitivityOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setSensitivity(opt.value);
                      setShowSensitivityDropdown(false);
                    }}
                    className={clsx(
                      'w-full px-3 py-2.5 text-left transition-colors',
                      sensitivity === opt.value
                        ? 'bg-primary-600/20 text-primary-300'
                        : 'text-slate-300 hover:bg-slate-700'
                    )}
                  >
                    <p className="text-sm font-medium">{opt.label}</p>
                    <p className="text-[10px] text-slate-500">{opt.description}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Scan Button */}
          <button
            onClick={handleScan}
            disabled={!text.trim() || loading}
            className={clsx(
              'flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors',
              text.trim() && !loading
                ? 'bg-primary-600 text-white hover:bg-primary-700'
                : 'bg-slate-700 text-slate-400 cursor-not-allowed'
            )}
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            {loading ? 'Scanning...' : 'Scan'}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <p className="text-sm text-red-400">{error}</p>
          </div>
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="mt-6 space-y-4">
          {/* Risk Summary */}
          <div className={clsx('p-4 rounded-lg border', riskColor.bg, riskColor.border)}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className={clsx('w-5 h-5', riskColor.text)} />
                <span className={clsx('text-lg font-bold', riskColor.text)}>
                  {result.is_injection ? 'Injection Detected' : 'No Injection Detected'}
                </span>
              </div>
              <span className={clsx('px-2.5 py-1 rounded-full text-xs font-bold uppercase', riskColor.bg, riskColor.text, riskColor.border, 'border')}>
                {riskLevel} risk
              </span>
            </div>

            {/* Confidence Bar */}
            <div className="mb-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-slate-400">Confidence</span>
                <span className={clsx('text-xs font-bold tabular-nums', riskColor.text)}>
                  {confidencePct}%
                </span>
              </div>
              <div className="w-full h-2 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className={clsx('h-full rounded-full transition-all duration-700 ease-out', riskColor.bar)}
                  style={{ width: `${confidencePct}%` }}
                />
              </div>
            </div>

            {result.details && (
              <p className="text-sm text-slate-400 mt-2">{result.details}</p>
            )}
          </div>

          {/* Detected Patterns */}
          {result.detected_patterns && result.detected_patterns.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-slate-300 mb-2">
                Detected Patterns ({result.detected_patterns.length})
              </h4>
              <div className="space-y-2">
                {result.detected_patterns.map((pattern, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 p-3 bg-slate-800/50 rounded-lg border border-slate-700/50"
                  >
                    <AlertTriangle className="w-4 h-4 text-yellow-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm text-slate-200 font-medium">
                        {pattern.name || pattern.pattern || `Pattern ${idx + 1}`}
                      </p>
                      {pattern.description && (
                        <p className="text-xs text-slate-400 mt-0.5">{pattern.description}</p>
                      )}
                      {pattern.category && (
                        <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-700 text-slate-400">
                          {pattern.category}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Clean result */}
          {result.detected_patterns && result.detected_patterns.length === 0 && !result.is_injection && (
            <div className="flex items-center gap-2 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <p className="text-sm text-emerald-400">No suspicious patterns found in this text.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
