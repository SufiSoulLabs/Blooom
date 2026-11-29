import type {
  AdaptationStyle,
  Goal,
  MemoryInsight,
  MemoryMaturity,
  TimeOfDay,
  TodayPulse,
} from '../types.ts';
import { isStreakCountingCheckIn, offsetDateKey, toLocalDateKey } from './streaks.ts';

export function getCurrentTimeOfDay(date: Date = new Date()): TimeOfDay {
  const hour = date.getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

export function getTimeGreeting(date: Date = new Date()): string {
  const tod = getCurrentTimeOfDay(date);
  if (tod === 'morning') return 'Good morning';
  if (tod === 'afternoon') return 'Good afternoon';
  return 'Good evening';
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T12:00:00`).getTime();
  const b = new Date(`${dateB}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

export function getMemoryMaturity(
  insight: MemoryInsight,
  todayKey: string = toLocalDateKey()
): MemoryMaturity {
  const refDate = insight.lastConfirmedAt || insight.learnedAt;
  const ageDays = daysBetween(refDate, todayKey);
  const count = insight.evidenceCount ?? 1;

  // Natural recency decay so Canopy never clings to an old version of the user
  if (ageDays >= 21) return 'fading';
  if (count >= 3) return 'steady';
  if (count === 2) return 'emerging';
  return 'tentative';
}

export function getMemoryMaturityLabel(maturity: MemoryMaturity): string {
  switch (maturity) {
    case 'tentative':
      return 'Noticed once';
    case 'emerging':
      return 'Showing up';
    case 'steady':
      return 'Steady pattern';
    case 'fading':
      return 'Older note';
  }
}

export function getRecentHeavyCountForGoal(
  goal: Goal,
  todayKey: string = toLocalDateKey()
): number {
  const startKey = offsetDateKey(-6);
  return goal.checkIns.filter(
    (c) => c.date >= startKey && c.date <= todayKey && c.reaction === 'heavy'
  ).length;
}

export function getActiveTodayPulse(
  pulse: TodayPulse | null | undefined,
  todayKey: string = toLocalDateKey()
): TodayPulse | null {
  if (!pulse || pulse.date !== todayKey) return null;
  return pulse;
}

export interface BehavioralProfileSummary {
  stage: 'exploring' | 'calibrating' | 'attuned';
  totalSessions: number;
  adaptationStyle: AdaptationStyle;
  promptBrief: string;
}

export function computeBehavioralProfile(params: {
  goals: Goal[];
  personalMemory: MemoryInsight[];
  adaptationStyle?: AdaptationStyle;
  todayPulse?: TodayPulse | null;
  todayKey?: string;
}): BehavioralProfileSummary {
  const todayKey = params.todayKey ?? toLocalDateKey();
  const style: AdaptationStyle = params.adaptationStyle ?? 'balanced';
  const activePulse = getActiveTodayPulse(params.todayPulse, todayKey);
  const start14 = offsetDateKey(-13);

  let totalSessions = 0;
  let recentEnjoyed = 0;
  let recentSteady = 0;
  let recentHeavy = 0;
  let recentTwoMin = 0;
  const todCounts: Record<TimeOfDay, number> = {
    morning: 0,
    afternoon: 0,
    evening: 0,
  };

  for (const goal of params.goals) {
    for (const c of goal.checkIns) {
      if (isStreakCountingCheckIn(c)) {
        totalSessions += 1;
      }
      if (c.date >= start14 && c.date <= todayKey) {
        if (c.reaction === 'enjoyed') recentEnjoyed += 1;
        if (c.reaction === 'steady') recentSteady += 1;
        if (c.reaction === 'heavy') recentHeavy += 1;
        if (c.reaction === 'two_min') recentTwoMin += 1;
        if (c.timeOfDay) {
          todCounts[c.timeOfDay] += 1;
        }
      }
    }
  }

  const stage: 'exploring' | 'calibrating' | 'attuned' =
    totalSessions < 5 ? 'exploring' : totalSessions < 15 ? 'calibrating' : 'attuned';

  const styleDirective =
    style === 'curious'
      ? 'User prefers CURIOUS adaptation: keep variety high, hold assumptions very lightly, and offer contrasting options often.'
      : style === 'close_fit'
        ? 'User prefers CLOSE-FIT adaptation: lean closely into steady patterns while still respecting when they explicitly shift.'
        : 'User prefers BALANCED adaptation: adapt progressively as patterns repeat, while always leaving room for fresh directions and change.';

  const stageDirective =
    stage === 'exploring'
      ? `EARLY EXPLORATION (${totalSessions} sessions so far): Still getting to know this person. Do NOT overfit or box them into rigid habits yet. Make gentle, easily reversible suggestions and offer varied angles.`
      : stage === 'calibrating'
        ? `CALIBRATING (${totalSessions} sessions so far): Real patterns are emerging. Lean into repeated preferences while keeping ~30% fresh exploration so they can surprise themselves.`
        : `DEEPLY ATTUNED (${totalSessions} sessions so far): Rich history available. Tailor closely to confirmed steady patterns, but re-check older/fading notes because people evolve.`;

  const todEntries = (Object.entries(todCounts) as Array<[TimeOfDay, number]>).filter(
    ([, n]) => n > 0
  );
  const todSummary =
    todEntries.length > 0
      ? todEntries
          .sort((a, b) => b[1] - a[1])
          .map(([t, n]) => `${t} (${n})`)
          .join(', ')
      : 'Not enough timing signal yet';

  const pulseSummary = activePulse
    ? `TODAY'S TEMPORARY STATE (for ${todayKey} ONLY — do NOT treat as a permanent trait): mode=${activePulse.mode}, user said: "${activePulse.userNote}".`
    : 'No temporary Today Pulse set.';

  const promptBrief = [
    stageDirective,
    styleDirective,
    `Last 14 days feeling mix: energizing=${recentEnjoyed}, steady=${recentSteady}, heavy=${recentHeavy}, just-2-min=${recentTwoMin}.`,
    `Recent active windows: ${todSummary}.`,
    pulseSummary,
  ].join('\n');

  return {
    stage,
    totalSessions,
    adaptationStyle: style,
    promptBrief,
  };
}

export interface TimeWindowStat {
  window: TimeOfDay;
  label: string;
  total: number;
  energizing: number;
  heavy: number;
}

export interface RhythmDayCell {
  date: string;
  label: string;
  count: number;
  dominantFeeling: 'enjoyed' | 'steady' | 'two_min' | 'heavy' | 'none';
  isToday: boolean;
}

export interface RhythmReflectionData {
  totalSessions28d: number;
  activeDays28d: number;
  windows: TimeWindowStat[];
  sweetSpot: TimeWindowStat | null;
  feelings: {
    enjoyed: number;
    steady: number;
    two_min: number;
    heavy: number;
  };
  days28: RhythmDayCell[];
  observation: string;
}

const WINDOW_LABELS: Record<TimeOfDay, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
};

export function computeRhythmReflection(
  goals: Goal[],
  todayKey: string = toLocalDateKey()
): RhythmReflectionData {
  const start28 = offsetDateKey(-27);

  const windowMap: Record<TimeOfDay, TimeWindowStat> = {
    morning: { window: 'morning', label: 'Morning', total: 0, energizing: 0, heavy: 0 },
    afternoon: { window: 'afternoon', label: 'Afternoon', total: 0, energizing: 0, heavy: 0 },
    evening: { window: 'evening', label: 'Evening', total: 0, energizing: 0, heavy: 0 },
  };

  const feelings = {
    enjoyed: 0,
    steady: 0,
    two_min: 0,
    heavy: 0,
  };

  const dayMap = new Map<
    string,
    { count: number; enjoyed: number; steady: number; two_min: number; heavy: number }
  >();

  let totalSessions28d = 0;

  for (const goal of goals) {
    for (const c of goal.checkIns) {
      if (c.date < start28 || c.date > todayKey) continue;
      if (!isStreakCountingCheckIn(c)) continue;

      totalSessions28d += 1;

      if (c.reaction === 'enjoyed') feelings.enjoyed += 1;
      else if (c.reaction === 'steady') feelings.steady += 1;
      else if (c.reaction === 'two_min') feelings.two_min += 1;
      else if (c.reaction === 'heavy') feelings.heavy += 1;

      if (c.timeOfDay) {
        const w = windowMap[c.timeOfDay];
        w.total += 1;
        if (c.reaction === 'enjoyed') w.energizing += 1;
        if (c.reaction === 'heavy') w.heavy += 1;
      }

      const bucket = dayMap.get(c.date) ?? {
        count: 0,
        enjoyed: 0,
        steady: 0,
        two_min: 0,
        heavy: 0,
      };
      bucket.count += 1;
      if (c.reaction === 'enjoyed') bucket.enjoyed += 1;
      else if (c.reaction === 'steady') bucket.steady += 1;
      else if (c.reaction === 'two_min') bucket.two_min += 1;
      else if (c.reaction === 'heavy') bucket.heavy += 1;
      dayMap.set(c.date, bucket);
    }
  }

  const days28: RhythmDayCell[] = [];
  for (let offset = -27; offset <= 0; offset++) {
    const dateKey = offsetDateKey(offset);
    const bucket = dayMap.get(dateKey);
    const d = new Date(`${dateKey}T12:00:00`);
    const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    let dominantFeeling: RhythmDayCell['dominantFeeling'] = 'none';
    if (bucket && bucket.count > 0) {
      if (bucket.enjoyed >= bucket.steady && bucket.enjoyed >= bucket.heavy && bucket.enjoyed > 0) {
        dominantFeeling = 'enjoyed';
      } else if (bucket.heavy > bucket.steady && bucket.heavy > bucket.two_min) {
        dominantFeeling = 'heavy';
      } else if (bucket.two_min > bucket.steady) {
        dominantFeeling = 'two_min';
      } else {
        dominantFeeling = 'steady';
      }
    }
    days28.push({
      date: dateKey,
      label,
      count: bucket?.count ?? 0,
      dominantFeeling,
      isToday: dateKey === todayKey,
    });
  }

  const windows: TimeWindowStat[] = [
    windowMap.morning,
    windowMap.afternoon,
    windowMap.evening,
  ];

  const timedSessions = windows.reduce((sum, w) => sum + w.total, 0);
  // Only highlight a sweet spot when there are >= 3 timed sessions so we never overfit on 1-2 days
  const sweetSpot =
    timedSessions >= 3
      ? [...windows].sort((a, b) => {
          const scoreA = a.total + a.energizing * 0.6 - a.heavy * 0.4;
          const scoreB = b.total + b.energizing * 0.6 - b.heavy * 0.4;
          return scoreB - scoreA;
        })[0]
      : null;

  const activeDays28d = days28.filter((d) => d.count > 0).length;

  let observation =
    'Still learning your rhythm — a few more check-ins will gently show when and how you flow best.';
  if (totalSessions28d >= 3) {
    if (sweetSpot && sweetSpot.total >= 2) {
      const energizingShare = Math.round((sweetSpot.energizing / sweetSpot.total) * 100);
      if (energizingShare >= 50) {
        observation = `${WINDOW_LABELS[sweetSpot.window]}s have been your smoothest window lately (${sweetSpot.total} sessions, mostly energizing).`;
      } else {
        observation = `You’ve shown up most steadily in the ${sweetSpot.label.toLowerCase()} (${sweetSpot.total} of your last ${timedSessions} timed sessions).`;
      }
    } else if (feelings.two_min >= Math.ceil(totalSessions28d * 0.4)) {
      observation = `Your 2-minute floor is doing real work lately (${feelings.two_min} of ${totalSessions28d} sessions) — keeping momentum alive on fuller days.`;
    } else if (feelings.heavy >= 3 && feelings.heavy >= Math.ceil(totalSessions28d * 0.35)) {
      observation = `Several recent sessions felt heavy (${feelings.heavy} in 28 days) — worth experimenting with a lighter step or new time of day.`;
    } else {
      observation = `You showed up on ${activeDays28d} of the last 28 days (${totalSessions28d} total sessions) — steady, sustainable progress.`;
    }
  }

  return {
    totalSessions28d,
    activeDays28d,
    windows,
    sweetSpot: sweetSpot && sweetSpot.total >= 2 ? sweetSpot : null,
    feelings,
    days28,
    observation,
  };
}

