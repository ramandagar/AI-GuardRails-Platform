import React, { useState, useEffect } from 'react';
import clsx from 'clsx';
import { AlertTriangle, X, Volume2, VolumeX } from 'lucide-react';
import useMonitoringStore from '../../store/monitoringStore';

export default function GuardrailAlertBanner() {
  const alerts = useMonitoringStore((s) => s.alerts);
  const dismissAlert = useMonitoringStore((s) => s.dismissAlert);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [progress, setProgress] = useState(100);

  const currentAlert = alerts.length > 0 ? alerts[0] : null;

  // Progress bar animation for auto-dismiss
  useEffect(() => {
    if (!currentAlert) return;

    setProgress(100);
    const duration = currentAlert.autoDismiss || 10000;
    const interval = 50;
    const step = (interval / duration) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev - step;
        if (next <= 0) {
          clearInterval(timer);
          return 0;
        }
        return next;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [currentAlert?.id]);

  // Sound notification
  useEffect(() => {
    if (currentAlert && soundEnabled) {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = 800;
        gain.gain.value = 0.1;
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } catch {
        // Audio not supported
      }
    }
  }, [currentAlert?.id, soundEnabled]);

  if (!currentAlert) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-xl px-4">
      <div className="relative overflow-hidden rounded-xl border border-red-500/30 bg-red-950/90 backdrop-blur-sm shadow-2xl shadow-red-500/20">
        {/* Progress bar */}
        <div className="absolute bottom-0 left-0 h-0.5 bg-red-500/60 transition-all duration-100 ease-linear" style={{ width: `${progress}%` }} />

        <div className="flex items-start gap-3 p-4">
          <div className="p-2 bg-red-500/20 rounded-lg shrink-0">
            <AlertTriangle className="w-5 h-5 text-red-400 animate-pulse" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <h4 className="text-sm font-bold text-red-300">Guardrail Alert</h4>
              {currentAlert.severity && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-red-500/20 text-red-400">
                  {currentAlert.severity}
                </span>
              )}
            </div>
            <p className="text-sm text-red-200/80 leading-relaxed">
              {currentAlert.message || 'A critical guardrail has been triggered.'}
            </p>
            {currentAlert.agentName && (
              <p className="text-xs text-red-300/60 mt-1">Agent: {currentAlert.agentName}</p>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="p-1.5 rounded-md text-red-400/60 hover:text-red-300 hover:bg-red-500/10 transition-colors"
              title={soundEnabled ? 'Mute alerts' : 'Enable sound'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              onClick={() => dismissAlert(currentAlert.id)}
              className="p-1.5 rounded-md text-red-400/60 hover:text-red-300 hover:bg-red-500/10 transition-colors"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
