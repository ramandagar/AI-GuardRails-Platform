import React, { useState } from 'react';
import clsx from 'clsx';
import {
  EyeOff,
  Search,
  Loader2,
  Copy,
  Check,
  AlertTriangle,
  ChevronDown,
  FileText,
  Hash,
  Eraser,
  Replace,
} from 'lucide-react';
import piiService from '../../services/piiService';

const strategyOptions = [
  { value: 'mask', label: 'Mask', description: 'Replace with *** characters', icon: EyeOff },
  { value: 'hash', label: 'Hash', description: 'Replace with SHA-256 hash', icon: Hash },
  { value: 'remove', label: 'Remove', description: 'Delete PII entirely', icon: Eraser },
  { value: 'replace', label: 'Replace', description: 'Replace with type labels', icon: Replace },
];

const piiTypeColors = {
  email: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  phone: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  ssn: 'bg-red-500/10 text-red-400 border-red-500/20',
  credit_card: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  name: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  address: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  ip_address: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  date_of_birth: 'bg-pink-500/10 text-pink-400 border-pink-500/20',
};

export default function PIIRedactor() {
  const [text, setText] = useState('');
  const [strategy, setStrategy] = useState('mask');
  const [loading, setLoading] = useState(false);
  const [detectResult, setDetectResult] = useState(null);
  const [redactResult, setRedactResult] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showStrategyDropdown, setShowStrategyDropdown] = useState(false);

  const handleScan = async () => {
    if (!text.trim()) return;

    setLoading(true);
    setError(null);
    setDetectResult(null);
    setRedactResult(null);

    try {
      const [detect, redact] = await Promise.all([
        piiService.detectPII(text),
        piiService.redactPII(text, strategy),
      ]);
      setDetectResult(detect);
      setRedactResult(redact);
    } catch (err) {
      setError(err.message || 'Failed to scan text');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!redactResult?.redacted_text) return;
    try {
      await navigator.clipboard.writeText(redactResult.redacted_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = redactResult.redacted_text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Aggregate PII by type for summary
  const piiSummary = detectResult?.entities
    ? detectResult.entities.reduce((acc, entity) => {
        const type = entity.type || 'unknown';
        acc[type] = (acc[type] || 0) + 1;
        return acc;
      }, {})
    : {};

  const selectedStrategy = strategyOptions.find((s) => s.value === strategy);
  const StrategyIcon = selectedStrategy?.icon || EyeOff;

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
            placeholder="Enter or paste text containing PII (emails, phone numbers, SSNs, etc.)..."
            className="w-full h-40 px-4 py-3 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 resize-none transition-colors"
          />
        </div>

        <div className="flex items-end gap-3">
          {/* Strategy Selector */}
          <div className="relative flex-1">
            <label className="block text-xs font-medium text-slate-400 mb-1.5 uppercase tracking-wider">
              Redaction Strategy
            </label>
            <button
              onClick={() => setShowStrategyDropdown(!showStrategyDropdown)}
              className="w-full flex items-center justify-between px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-200 hover:border-slate-600 transition-colors"
            >
              <div className="flex items-center gap-2">
                <StrategyIcon className="w-4 h-4 text-slate-400" />
                <span>{selectedStrategy?.label}</span>
              </div>
              <ChevronDown className={clsx('w-4 h-4 text-slate-400 transition-transform', showStrategyDropdown && 'rotate-180')} />
            </button>
            {showStrategyDropdown && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-10 overflow-hidden">
                {strategyOptions.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.value}
                      onClick={() => {
                        setStrategy(opt.value);
                        setShowStrategyDropdown(false);
                      }}
                      className={clsx(
                        'w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors',
                        strategy === opt.value
                          ? 'bg-primary-600/20 text-primary-300'
                          : 'text-slate-300 hover:bg-slate-700'
                      )}
                    >
                      <Icon className="w-4 h-4 text-slate-400" />
                      <div>
                        <p className="text-sm font-medium">{opt.label}</p>
                        <p className="text-[10px] text-slate-500">{opt.description}</p>
                      </div>
                    </button>
                  );
                })}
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
            {loading ? 'Scanning...' : 'Scan & Redact'}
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
      {(detectResult || redactResult) && (
        <div className="mt-6 space-y-4">
          {/* PII Summary */}
          {Object.keys(piiSummary).length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-slate-300 mb-2">
                Detected PII ({detectResult?.entities?.length || 0} instances)
              </h4>
              <div className="flex flex-wrap gap-2">
                {Object.entries(piiSummary).map(([type, count]) => {
                  const colorClass = piiTypeColors[type] || 'bg-slate-500/10 text-slate-400 border-slate-500/20';
                  return (
                    <span
                      key={type}
                      className={clsx(
                        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border',
                        colorClass
                      )}
                    >
                      <span className="capitalize">{type.replace(/_/g, ' ')}</span>
                      <span className="font-bold">{count}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* No PII found */}
          {detectResult?.entities?.length === 0 && (
            <div className="flex items-center gap-2 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
              <Check className="w-4 h-4 text-emerald-400" />
              <p className="text-sm text-emerald-400">No PII detected in this text.</p>
            </div>
          )}

          {/* Redacted Text Preview */}
          {redactResult?.redacted_text && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Redacted Text
                </h4>
                <button
                  onClick={handleCopy}
                  className={clsx(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                    copied
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
                  )}
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
              <div className="p-4 bg-slate-900 border border-slate-700 rounded-lg">
                <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed font-mono">
                  {redactResult.redacted_text}
                </p>
              </div>
            </div>
          )}

          {/* Entity Details */}
          {detectResult?.entities && detectResult.entities.length > 0 && (
            <details className="group">
              <summary className="text-xs text-slate-400 cursor-pointer hover:text-slate-300 transition-colors">
                Show detected entities ({detectResult.entities.length})
              </summary>
              <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto">
                {detectResult.entities.map((entity, idx) => {
                  const colorClass = piiTypeColors[entity.type] || 'bg-slate-500/10 text-slate-400 border-slate-500/20';
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 bg-slate-800/50 rounded border border-slate-700/50"
                    >
                      <div className="flex items-center gap-2">
                        <span className={clsx('px-1.5 py-0.5 rounded text-[10px] font-medium border', colorClass)}>
                          {entity.type}
                        </span>
                        <span className="text-xs text-slate-400 font-mono">
                          {entity.value}
                        </span>
                      </div>
                      {entity.confidence != null && (
                        <span className="text-[10px] text-slate-500">
                          {Math.round(entity.confidence * 100)}%
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
