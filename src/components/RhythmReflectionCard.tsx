import type { ReactNode } from 'react';
import { Sunrise, Sun, Moon } from 'lucide-react';
import type { Goal, TimeOfDay } from '../types.ts';
import { computeRhythmReflection } from '../utils/adaptation.ts';

interface RhythmReflectionCardProps {
  goals: Goal[];
  headerAction?: ReactNode;
  tuneUpSlot?: ReactNode;
}

const WINDOW_ICONS: Record<TimeOfDay, typeof Sunrise> = {
  morning: Sunrise,
  afternoon: Sun,
  evening: Moon,
};

export function RhythmReflectionCard({
  goals,
  headerAction,
  tuneUpSlot,
}: RhythmReflectionCardProps) {
  const reflection = computeRhythmReflection(goals);
  const maxWindowTotal = Math.max(1, ...reflection.windows.map((w) => w.total));
  const totalFeelings =
    reflection.feelings.enjoyed +
    reflection.feelings.steady +
    reflection.feelings.two_min +
    reflection.feelings.heavy;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Rhythm & Weekly Tune-Up
            </h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {reflection.activeDays28d} / 28 active days
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{reflection.observation}</p>
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {tuneUpSlot}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
        {/* When You Thrive */}
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-semibold text-slate-700">When You Show Up</div>
          <div className="space-y-2.5">
            {reflection.windows.map((w) => {
              const Icon = WINDOW_ICONS[w.window];
              const isSweetSpot = reflection.sweetSpot?.window === w.window;
              const widthPct = w.total > 0 ? Math.max(10, Math.round((w.total / maxWindowTotal) * 100)) : 0;
              return (
                <div key={w.window} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                      <Icon
                        className={`h-3.5 w-3.5 ${
                          isSweetSpot ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      />
                      <span>{w.label}</span>
                      {isSweetSpot && (
                        <span className="text-[11px] font-medium text-emerald-700">· Smoothest</span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      {w.total}
                      {w.energizing > 0 ? ` (${w.energizing} energizing)` : ''}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isSweetSpot ? 'bg-emerald-600' : 'bg-slate-400'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* How Sessions Felt */}
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-semibold text-slate-700">How Sessions Felt</div>
          {totalFeelings === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              Tap how a session felt after checking in—your energy balance across the month will gently fill in here.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                {reflection.feelings.enjoyed > 0 && (
                  <div
                    className="h-full bg-emerald-600"
                    style={{
                      width: `${(reflection.feelings.enjoyed / totalFeelings) * 100}%`,
                    }}
                    title={`Energizing: ${reflection.feelings.enjoyed}`}
                  />
                )}
                {reflection.feelings.steady > 0 && (
                  <div
                    className="h-full bg-slate-500"
                    style={{
                      width: `${(reflection.feelings.steady / totalFeelings) * 100}%`,
                    }}
                    title={`Steady: ${reflection.feelings.steady}`}
                  />
                )}
                {reflection.feelings.two_min > 0 && (
                  <div
                    className="h-full bg-emerald-300"
                    style={{
                      width: `${(reflection.feelings.two_min / totalFeelings) * 100}%`,
                    }}
                    title={`Just 2 min: ${reflection.feelings.two_min}`}
                  />
                )}
                {reflection.feelings.heavy > 0 && (
                  <div
                    className="h-full bg-amber-400"
                    style={{
                      width: `${(reflection.feelings.heavy / totalFeelings) * 100}%`,
                    }}
                    title={`Felt heavy: ${reflection.feelings.heavy}`}
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-emerald-600 shrink-0" />
                    <span>Energizing</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {reflection.feelings.enjoyed}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-slate-500 shrink-0" />
                    <span>Steady</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {reflection.feelings.steady}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-emerald-300 shrink-0" />
                    <span>2-min floor</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {reflection.feelings.two_min}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-xs bg-amber-400 shrink-0" />
                    <span>Felt heavy</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {reflection.feelings.heavy}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Last 28 Days Consistency Grid */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-semibold text-slate-700">Last 28 Days</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">
              {reflection.totalSessions28d} sessions
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {reflection.days28.map((day) => {
              let bgClass = 'bg-slate-100';
              if (day.count > 0) {
                if (day.dominantFeeling === 'enjoyed') bgClass = 'bg-emerald-600';
                else if (day.dominantFeeling === 'heavy') bgClass = 'bg-amber-400';
                else if (day.dominantFeeling === 'two_min') bgClass = 'bg-emerald-300';
                else bgClass = 'bg-emerald-500';
              }
              return (
                <div
                  key={day.date}
                  title={`${day.label}: ${
                    day.count === 0
                      ? 'Rest day'
                      : `${day.count} ${day.count === 1 ? 'session' : 'sessions'}`
                  }`}
                  className={`h-5 rounded-[4px] transition-colors ${bgClass} ${
                    day.isToday ? 'ring-2 ring-slate-900/35 ring-offset-1' : ''
                  }`}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>4 weeks ago</span>
            <span>Today</span>
          </div>
        </div>
      </div>
    </section>
  );
}
