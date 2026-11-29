import { useEffect, useState } from 'react';

interface ThinkingStepsProps {
  phases: string[];
  intervalMs?: number;
  compact?: boolean;
}

export function ThinkingSteps({
  phases,
  intervalMs = 1350,
  compact = false,
}: ThinkingStepsProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
    if (phases.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev < phases.length - 1 ? prev + 1 : prev));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [phases, intervalMs]);

  const currentLabel = phases[Math.min(index, phases.length - 1)] ?? 'Working on it...';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`canopy-fade-up rounded-lg border border-slate-200 bg-slate-50/80 ${
        compact ? 'px-3 py-2.5 space-y-2' : 'px-4 py-3.5 space-y-2.5'
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-slate-800">{currentLabel}</span>
        {phases.length > 1 && (
          <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
            {index + 1}/{phases.length}
          </span>
        )}
      </div>
      <div className="h-1 w-full rounded-full bg-slate-200/80 overflow-hidden">
        <div className="h-full w-2/5 rounded-full bg-emerald-600 canopy-progress-bar" />
      </div>
    </div>
  );
}
