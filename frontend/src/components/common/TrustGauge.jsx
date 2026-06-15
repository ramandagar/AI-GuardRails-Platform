import React, { useEffect, useState } from 'react';
import clsx from 'clsx';

function getColor(score) {
  if (score >= 80) return { stroke: '#22c55e', text: 'text-success-600', bg: 'bg-success-50', label: 'Excellent' };
  if (score >= 60) return { stroke: '#f59e0b', text: 'text-warning-600', bg: 'bg-warning-50', label: 'Good' };
  if (score >= 40) return { stroke: '#f97316', text: 'text-orange-600', bg: 'bg-orange-50', label: 'Fair' };
  return { stroke: '#ef4444', text: 'text-danger-600', bg: 'bg-danger-50', label: 'Poor' };
}

export default function TrustGauge({ score = 0, size = 'md', showLabel = true, animate = true }) {
  const [animatedScore, setAnimatedScore] = useState(animate ? 0 : score);
  const colors = getColor(score);

  useEffect(() => {
    if (!animate) {
      setAnimatedScore(score);
      return;
    }
    const duration = 1000;
    const startTime = Date.now();
    const startVal = 0;

    function tick() {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(startVal + (score - startVal) * eased));
      if (progress < 1) requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }, [score, animate]);

  const sizes = {
    sm: { svg: 80, radius: 32, strokeWidth: 6, fontSize: 'text-lg' },
    md: { svg: 120, radius: 48, strokeWidth: 8, fontSize: 'text-2xl' },
    lg: { svg: 160, radius: 64, strokeWidth: 10, fontSize: 'text-3xl' },
    xl: { svg: 200, radius: 82, strokeWidth: 12, fontSize: 'text-4xl' },
  };

  const s = sizes[size];
  const circumference = 2 * Math.PI * s.radius;
  const offset = circumference - (animatedScore / 100) * circumference;
  const center = s.svg / 2;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: s.svg, height: s.svg }}>
        <svg
          width={s.svg}
          height={s.svg}
          className="transform -rotate-90"
          viewBox={`0 0 ${s.svg} ${s.svg}`}
        >
          {/* Background circle */}
          <circle
            cx={center}
            cy={center}
            r={s.radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={s.strokeWidth}
          />
          {/* Progress circle */}
          <circle
            cx={center}
            cy={center}
            r={s.radius}
            fill="none"
            stroke={colors.stroke}
            strokeWidth={s.strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-1000 ease-out"
          />
        </svg>
        {/* Score text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={clsx('font-bold', s.fontSize, colors.text)}>
            {animatedScore}
          </span>
          <span className="text-[10px] text-slate-400 font-medium">/ 100</span>
        </div>
      </div>
      {showLabel && (
        <span className={clsx('text-xs font-medium px-2 py-0.5 rounded-full', colors.bg, colors.text)}>
          {colors.label}
        </span>
      )}
    </div>
  );
}
