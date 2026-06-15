import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FileText, Play, Pause, SkipForward, SkipBack, ChevronRight, AlertTriangle, Loader2, Clock, Search, Filter, Activity } from 'lucide-react';
import clsx from 'clsx';
import incidentService from '../services/incidentService';
import { agentService } from '../services/agentService';

const stepTypeConfig = {
  input: { color: 'bg-blue-500', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  processing: { color: 'bg-indigo-500', bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  guardrail: { color: 'bg-emerald-500', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  tool: { color: 'bg-amber-500', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  output: { color: 'bg-cyan-500', bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' },
  error: { color: 'bg-red-500', bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' },
};

function IncidentSelector({ incidents, selectedIncident, onSelect, loading }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
        <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
          <FileText className="w-4 h-4 text-slate-400" />
          Sessions
        </h3>
      </div>
      <div className="max-h-[500px] overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
          </div>
        ) : incidents.length === 0 ? (
          <div className="text-center py-12">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-400">No incidents found</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {incidents.map((incident, idx) => (
              <button
                key={incident.id || idx}
                onClick={() => onSelect(incident)}
                className={clsx(
                  'w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-center gap-3',
                  selectedIncident?.id === incident.id && 'bg-primary-50 border-l-2 border-l-primary-500'
                )}
              >
                <div className={clsx(
                  'w-2 h-2 rounded-full shrink-0',
                  incident.status === 'failed' || incident.status === 'aborted' ? 'bg-red-500' : 'bg-emerald-500'
                )} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-700 truncate">
                    {incident.session_id || `Session ${incident.id || idx + 1}`}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Agent: {incident.agent_id || incident.agent_name || 'Unknown'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {incident.created_at ? new Date(incident.created_at).toLocaleString() : '-'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TimelineStep({ step, isActive, onClick, index }) {
  const config = stepTypeConfig[step.type] || stepTypeConfig.processing;

  return (
    <div
      onClick={() => onClick(step)}
      className={clsx(
        'relative flex gap-4 cursor-pointer group pb-6',
        isActive && 'scale-[1.01]'
      )}
    >
      {/* Vertical line */}
      <div className="flex flex-col items-center">
        <div className={clsx(
          'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 z-10 transition-all',
          config.color,
          isActive && 'ring-4 ring-offset-2 ring-offset-white',
          isActive && step.type === 'error' ? 'ring-red-200' : isActive ? 'ring-primary-200' : ''
        )}>
          {step.step || index + 1}
        </div>
        <div className="w-0.5 flex-1 bg-slate-200 mt-1" />
      </div>

      {/* Content */}
      <div className={clsx(
        'flex-1 pb-2 transition-all',
        isActive && 'bg-white rounded-lg shadow-sm border border-slate-200 p-3 -mt-1'
      )}>
        <div className="flex items-center gap-2 mb-1">
          <span className={clsx('inline-flex px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full', config.bg, config.text)}>
            {step.type || 'unknown'}
          </span>
          <span className="text-[10px] text-slate-400">
            {step.timestamp ? new Date(step.timestamp).toLocaleTimeString() : '-'}
          </span>
        </div>
        <p className={clsx('text-sm', isActive ? 'text-slate-900 font-medium' : 'text-slate-600 group-hover:text-slate-800')}>
          {step.content || step.message || `Step ${step.step || index + 1}`}
        </p>
        {step.details && (
          <p className="text-xs text-slate-500 mt-1">{step.details}</p>
        )}
      </div>
    </div>
  );
}

function StepDetailPanel({ step, onClose }) {
  if (!step) return null;
  const config = stepTypeConfig[step.type] || stepTypeConfig.processing;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className={clsx('px-4 py-3 border-b rounded-t-xl', config.bg, config.border)}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={clsx('inline-flex px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full', config.bg, config.text)}>
              {step.type}
            </span>
            <span className="text-xs text-slate-500">Step {step.step}</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-sm">&times;</button>
        </div>
      </div>
      <div className="p-4 space-y-3">
        <div>
          <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">Content</p>
          <p className="text-sm text-slate-700">{step.content || step.message || '-'}</p>
        </div>
        {step.details && (
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">Details</p>
            <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg">{step.details}</p>
          </div>
        )}
        {step.metadata && (
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">Metadata</p>
            <pre className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg overflow-x-auto">
              {typeof step.metadata === 'string' ? step.metadata : JSON.stringify(step.metadata, null, 2)}
            </pre>
          </div>
        )}
        <div className="flex items-center gap-4 text-xs text-slate-400 pt-2 border-t border-slate-100">
          {step.timestamp && (
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(step.timestamp).toLocaleString()}
            </span>
          )}
          {step.duration != null && (
            <span>Duration: {step.duration}ms</span>
          )}
        </div>
      </div>
    </div>
  );
}

function ReplayControls({ playing, onPlayPause, onStepForward, onStepBack, currentStep, totalSteps }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm">
      <button
        onClick={onStepBack}
        disabled={currentStep <= 0}
        className="p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        title="Step back"
      >
        <SkipBack className="w-4 h-4" />
      </button>
      <button
        onClick={onPlayPause}
        className="p-3 rounded-xl bg-primary-600 text-white hover:bg-primary-700 transition-colors shadow-sm"
        title={playing ? 'Pause' : 'Play'}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>
      <button
        onClick={onStepForward}
        disabled={currentStep >= totalSteps - 1}
        className="p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        title="Step forward"
      >
        <SkipForward className="w-4 h-4" />
      </button>
      <div className="flex-1 mx-3">
        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-primary-500 rounded-full transition-all duration-300"
            style={{ width: totalSteps > 0 ? `${((currentStep + 1) / totalSteps) * 100}%` : '0%' }}
          />
        </div>
      </div>
      <span className="text-xs text-slate-500 font-mono min-w-[60px] text-right">
        {currentStep + 1} / {totalSteps}
      </span>
    </div>
  );
}

function ReportPanel({ report, loading }) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center justify-center py-6">
          <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
        </div>
      </div>
    );
  }

  if (!report) return null;

  const riskColors = {
    low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    medium: 'bg-amber-50 text-amber-700 border-amber-200',
    high: 'bg-red-50 text-red-700 border-red-200',
    critical: 'bg-red-100 text-red-800 border-red-300',
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 rounded-t-xl">
        <h3 className="text-sm font-semibold text-slate-700">Incident Report</h3>
      </div>
      <div className="p-4 space-y-4">
        {report.risk_level && (
          <div className={clsx('inline-flex items-center px-3 py-1.5 rounded-lg border text-sm font-semibold',
            riskColors[report.risk_level] || riskColors.medium
          )}>
            Risk Level: {report.risk_level.toUpperCase()}
          </div>
        )}

        {report.summary && (
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">Summary</p>
            <p className="text-sm text-slate-700">{report.summary}</p>
          </div>
        )}

        {report.findings && report.findings.length > 0 && (
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">Findings</p>
            <ul className="space-y-1">
              {report.findings.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        )}

        {report.recommendations && report.recommendations.length > 0 && (
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">Recommendations</p>
            <ul className="space-y-1">
              {report.recommendations.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                  <Activity className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                  {r}
                </li>
              ))}
            </ul>
          </div>
        )}

        {report.generated_at && (
          <p className="text-[10px] text-slate-400 pt-2 border-t border-slate-100">
            Generated: {new Date(report.generated_at).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}

export default function IncidentReplayPage() {
  const [incidents, setIncidents] = useState([]);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [timeline, setTimeline] = useState(null);
  const [report, setReport] = useState(null);
  const [activeStep, setActiveStep] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [error, setError] = useState(null);
  const playIntervalRef = useRef(null);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await incidentService.getIncidents();
      setIncidents(Array.isArray(data) ? data : []);
    } catch (e) {
      setError('Failed to load incidents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadIncidents(); }, [loadIncidents]);

  const loadTimeline = useCallback(async (incident) => {
    if (!incident) return;
    setTimelineLoading(true);
    setActiveStep(null);
    setCurrentStep(0);
    setPlaying(false);
    setReport(null);
    try {
      const sessionId = incident.session_id || incident.id;
      const data = await incidentService.getTimeline(sessionId);
      setTimeline(data);
      if (data?.steps?.length > 0) {
        setActiveStep(data.steps[0]);
      }
    } catch (e) {
      setError('Failed to load timeline');
      setTimeline(null);
    } finally {
      setTimelineLoading(false);
    }
  }, []);

  const handleSelectIncident = useCallback((incident) => {
    setSelectedIncident(incident);
    loadTimeline(incident);
  }, [loadTimeline]);

  const handleLoadReport = useCallback(async () => {
    if (!selectedIncident) return;
    setReportLoading(true);
    try {
      const sessionId = selectedIncident.session_id || selectedIncident.id;
      const data = await incidentService.getReport(sessionId);
      setReport(data);
    } catch (e) {
      setError('Failed to load report');
    } finally {
      setReportLoading(false);
    }
  }, [selectedIncident]);

  const steps = timeline?.steps || [];

  const handleStepClick = useCallback((step) => {
    setActiveStep(step);
    setCurrentStep(step.step ? step.step - 1 : 0);
  }, []);

  const handleStepForward = useCallback(() => {
    const nextIdx = Math.min(currentStep + 1, steps.length - 1);
    setCurrentStep(nextIdx);
    setActiveStep(steps[nextIdx]);
  }, [currentStep, steps]);

  const handleStepBack = useCallback(() => {
    const prevIdx = Math.max(currentStep - 1, 0);
    setCurrentStep(prevIdx);
    setActiveStep(steps[prevIdx]);
  }, [currentStep, steps]);

  const handlePlayPause = useCallback(() => {
    setPlaying(prev => !prev);
  }, []);

  useEffect(() => {
    if (playing && steps.length > 0) {
      playIntervalRef.current = setInterval(() => {
        setCurrentStep(prev => {
          const nextIdx = prev + 1;
          if (nextIdx >= steps.length) {
            setPlaying(false);
            return prev;
          }
          setActiveStep(steps[nextIdx]);
          return nextIdx;
        });
      }, 1200);
    }
    return () => {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current);
    };
  }, [playing, steps]);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-violet-50 rounded-xl">
            <FileText className="w-5 h-5 text-violet-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Incident Replay & Forensics</h1>
            <p className="text-sm text-slate-500">Step-by-step replay of agent execution sessions for forensic analysis</p>
          </div>
        </div>
        {selectedIncident && (
          <button
            onClick={handleLoadReport}
            disabled={reportLoading}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors shadow-sm"
          >
            {reportLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Generate Report
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">&times;</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Incident List */}
        <div className="lg:col-span-3">
          <IncidentSelector
            incidents={incidents}
            selectedIncident={selectedIncident}
            onSelect={handleSelectIncident}
            loading={loading}
          />
        </div>

        {/* Center: Timeline */}
        <div className="lg:col-span-5 space-y-4">
          {selectedIncident ? (
            <>
              <ReplayControls
                playing={playing}
                onPlayPause={handlePlayPause}
                onStepForward={handleStepForward}
                onStepBack={handleStepBack}
                currentStep={currentStep}
                totalSteps={steps.length}
              />

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-400" />
                  Execution Timeline
                </h3>
                {timelineLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
                  </div>
                ) : steps.length === 0 ? (
                  <div className="text-center py-12">
                    <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs text-slate-400">No timeline data available</p>
                  </div>
                ) : (
                  <div className="space-y-0">
                    {steps.map((step, idx) => (
                      <TimelineStep
                        key={idx}
                        step={step}
                        index={idx}
                        isActive={activeStep?.step === step.step || (activeStep == null && idx === currentStep)}
                        onClick={handleStepClick}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-64 bg-white rounded-xl border border-slate-200 shadow-sm">
              <div className="text-center">
                <Search className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="text-sm text-slate-500 font-medium">Select an incident to replay</p>
                <p className="text-xs text-slate-400 mt-1">Choose a session from the left panel</p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Detail + Report */}
        <div className="lg:col-span-4 space-y-4">
          {activeStep ? (
            <StepDetailPanel step={activeStep} onClose={() => setActiveStep(null)} />
          ) : (
            <div className="flex items-center justify-center h-40 bg-white rounded-xl border border-slate-200 shadow-sm">
              <div className="text-center">
                <Activity className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs text-slate-400">Click a step to see details</p>
              </div>
            </div>
          )}

          <ReportPanel report={report} loading={reportLoading} />
        </div>
      </div>
    </div>
  );
}
