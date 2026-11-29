import type {
  CadenceType,
  CheckIn,
  CheckInReaction,
  Goal,
  LearnedInsightDraft,
  MemoryInsight,
} from '../types.ts';

export const REACTION_LABELS: Record<CheckInReaction, string> = {
  enjoyed: 'Energizing',
  steady: 'Steady',
  heavy: 'Felt heavy',
  two_min: 'Just 2 min',
  no_fit: 'Didn’t fit',
  obstacle: 'Hit obstacle',
};

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function offsetDateKey(daysOffset: number, base: Date = new Date()): string {
  const d = new Date(base);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  return toLocalDateKey(d);
}

export function formatDisplayDate(isoOrDateKey: string): string {
  if (!isoOrDateKey) return '';
  const date =
    isoOrDateKey.length === 10
      ? new Date(`${isoOrDateKey}T12:00:00`)
      : new Date(isoOrDateKey);
  if (Number.isNaN(date.getTime())) return isoOrDateKey;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function isStreakCountingCheckIn(c: CheckIn): boolean {
  return (
    c.reaction === 'enjoyed' ||
    c.reaction === 'steady' ||
    c.reaction === 'heavy' ||
    c.reaction === 'two_min'
  );
}

export function isCheckedInToday(
  checkIns: CheckIn[],
  todayKey: string = toLocalDateKey()
): boolean {
  return checkIns.some((c) => c.date === todayKey && isStreakCountingCheckIn(c));
}

function getUniqueSortedDates(checkIns: CheckIn[]): string[] {
  const set = new Set<string>(
    checkIns.filter(isStreakCountingCheckIn).map((c) => c.date)
  );
  return Array.from(set).sort();
}

function diffDays(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T12:00:00`).getTime();
  const b = new Date(`${dateB}T12:00:00`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function getMaxGapForCadence(cadence: CadenceType): number {
  return cadence === 'daily' ? 1 : cadence === 'three_per_week' ? 3 : 7;
}

export function calculateCurrentStreak(
  checkIns: CheckIn[],
  cadence: CadenceType,
  todayKey: string = toLocalDateKey(),
  pausedAt?: string
): number {
  const dates = getUniqueSortedDates(checkIns);
  if (dates.length === 0) return 0;
  const maxGap = getMaxGapForCadence(cadence);
  const referenceDay = pausedAt || todayKey;

  const latest = dates[dates.length - 1];
  const gapFromRef = diffDays(latest, referenceDay);

  if (gapFromRef > maxGap) {
    return 0;
  }

  let streak = 1;
  for (let i = dates.length - 1; i > 0; i--) {
    const gap = diffDays(dates[i - 1], dates[i]);
    if (gap <= maxGap && gap >= 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function calculateBestStreak(
  checkIns: CheckIn[],
  cadence: CadenceType
): number {
  const dates = getUniqueSortedDates(checkIns);
  if (dates.length === 0) return 0;
  const maxGap = getMaxGapForCadence(cadence);

  let best = 1;
  let current = 1;
  for (let i = 1; i < dates.length; i++) {
    const gap = diffDays(dates[i - 1], dates[i]);
    if (gap <= maxGap && gap >= 1) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

export function isGoalScheduledToday(
  goal: Goal,
  todayKey: string = toLocalDateKey()
): boolean {
  if (goal.status !== 'active') return false;
  if (isCheckedInToday(goal.checkIns, todayKey)) return true;
  if (goal.cadence === 'daily') return true;

  const sevenDaysAgo = offsetDateKey(-6);
  const checkInsLast7Days = goal.checkIns.filter(
    (c) => isStreakCountingCheckIn(c) && c.date >= sevenDaysAgo && c.date <= todayKey
  ).length;
  const target = goal.cadence === 'three_per_week' ? 3 : 1;
  return checkInsLast7Days < target;
}

export function shouldPromptDiscoveryCheckIn(goal: Goal): boolean {
  const count = goal.checkIns.filter(isStreakCountingCheckIn).length;
  const last = goal.lastDeepenedAtCheckIns ?? 0;
  return count >= 3 && count - last >= 3;
}

export function getMissedDaysForBounceBack(
  goal: Goal,
  todayKey: string = toLocalDateKey()
): number | null {
  if (goal.status !== 'active') return null;
  if (isCheckedInToday(goal.checkIns, todayKey)) return null;
  if (goal.bounceBackDismissedDate === todayKey) return null;

  const threshold = goal.cadence === 'daily' ? 2 : goal.cadence === 'three_per_week' ? 4 : 9;
  const dates = getUniqueSortedDates(goal.checkIns);
  const referenceDate = dates.length > 0 ? dates[dates.length - 1] : goal.createdAt;
  if (!referenceDate) return null;

  const daysSince = diffDays(referenceDate, todayKey);
  if (daysSince >= threshold) {
    return daysSince;
  }
  return null;
}

export function getActiveStepForGoal(goal: Goal): {
  branchId: string | null;
  branchTitle: string | null;
  stepId: string | null;
  title: string;
  detail: string;
  isBranchStep: boolean;
} {
  for (const branch of goal.branches) {
    const pending = branch.steps.find((s) => !s.completed);
    if (pending) {
      return {
        branchId: branch.id,
        branchTitle: branch.title,
        stepId: pending.id,
        title: pending.title,
        detail: pending.detail,
        isBranchStep: true,
      };
    }
  }
  return {
    branchId: null,
    branchTitle: null,
    stepId: null,
    title: goal.rootPractice,
    detail: 'Your steady foundation.',
    isBranchStep: false,
  };
}

export function countCompletedSteps(goal: Goal): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const branch of goal.branches) {
    for (const step of branch.steps) {
      total += 1;
      if (step.completed) done += 1;
    }
  }
  return { done, total };
}

export function getLast14DaysCadence(checkIns: CheckIn[], base: Date = new Date()) {
  const completedSet = new Set(
    checkIns.filter(isStreakCountingCheckIn).map((c) => c.date)
  );
  const todayKey = toLocalDateKey(base);
  const cells: Array<{
    date: string;
    label: string;
    completed: boolean;
    isToday: boolean;
  }> = [];

  for (let offset = -13; offset <= 0; offset++) {
    const key = offsetDateKey(offset, base);
    const d = new Date(`${key}T12:00:00`);
    cells.push({
      date: key,
      label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      completed: completedSet.has(key),
      isToday: key === todayKey,
    });
  }
  return cells;
}

export function formatCadenceLabel(cadence: CadenceType): string {
  switch (cadence) {
    case 'daily':
      return 'Daily';
    case 'three_per_week':
      return '3x / week';
    case 'weekly':
      return 'Weekly';
  }
}

export function getWeeklySummaryStats(goals: Goal[], todayKey: string = toLocalDateKey()) {
  const startKey = offsetDateKey(-6);
  const activeGoals = goals.filter((g) => g.status === 'active');

  let targetSessions = 0;
  let completedSessions = 0;
  let enjoyedCount = 0;
  let twoMinSessions = 0;
  let obstacleOrNoFitCount = 0;

  for (const g of activeGoals) {
    targetSessions += g.cadence === 'daily' ? 7 : g.cadence === 'three_per_week' ? 3 : 1;
    const recent = g.checkIns.filter((c) => c.date >= startKey && c.date <= todayKey);
    for (const c of recent) {
      if (isStreakCountingCheckIn(c)) completedSessions += 1;
      if (c.reaction === 'enjoyed') enjoyedCount += 1;
      if (c.reaction === 'two_min') twoMinSessions += 1;
      if (c.reaction === 'obstacle' || c.reaction === 'no_fit' || c.reaction === 'heavy') {
        obstacleOrNoFitCount += 1;
      }
    }
  }

  return {
    activeCount: activeGoals.length,
    targetSessions,
    completedSessions,
    enjoyedCount,
    twoMinSessions,
    obstacleOrNoFitCount,
  };
}

export function normalizeGoalDefaults(
  raw: Partial<Goal> & Pick<Goal, 'id' | 'title'>
): Goal {
  const rawCheckIns = Array.isArray(raw.checkIns) ? raw.checkIns : [];
  const migratedCheckIns: CheckIn[] = rawCheckIns.map((c) => {
    const legacy = c as unknown as {
      id: string;
      date: string;
      reaction?: CheckInReaction;
      timeOfDay?: 'morning' | 'afternoon' | 'evening';
      mode?: string;
      stepId?: string;
      stepTitle?: string;
      note?: string;
      createdAt?: string;
    };
    const reaction: CheckInReaction =
      legacy.reaction ?? (legacy.mode === 'two_min' ? 'two_min' : 'enjoyed');
    return {
      id: legacy.id,
      date: legacy.date,
      reaction,
      timeOfDay: legacy.timeOfDay,
      stepId: legacy.stepId,
      stepTitle: legacy.stepTitle,
      note: legacy.note,
      createdAt: legacy.createdAt ?? legacy.date,
    };
  });

  const rawBranches = Array.isArray(raw.branches) ? raw.branches : [];
  const migratedBranches = rawBranches.map((b) => ({
    ...b,
    steps: (b.steps ?? []).map((s) => ({
      id: s.id,
      title: s.title,
      detail: s.detail,
      completed: Boolean(s.completed),
      completedAt: s.completedAt,
    })),
  }));

  const rawObstacles = Array.isArray(raw.obstacles) ? raw.obstacles : [];
  const migratedObstacles = rawObstacles.map((o) => ({
    id: o.id,
    trigger: o.trigger,
    fallback: o.fallback,
  }));

  return {
    id: raw.id,
    title: raw.title,
    purpose: raw.purpose ?? '',
    category: raw.category ?? 'Personal Growth',
    cadence: raw.cadence ?? 'daily',
    status: raw.status ?? 'active',
    pausedAt: raw.pausedAt,
    bounceBackDismissedDate: raw.bounceBackDismissedDate,
    rootPractice: raw.rootPractice ?? raw.title,
    twoMinuteStep:
      raw.twoMinuteStep ||
      `Spend 2 quiet minutes starting "${raw.rootPractice ?? raw.title}"`,
    implementationIntention: raw.implementationIntention ?? {
      when: '08:00 AM',
      where: 'Workspace',
      cue: 'After morning coffee',
    },
    obstacles: migratedObstacles,
    lastDeepenedAtCheckIns: raw.lastDeepenedAtCheckIns ?? 0,
    createdAt: raw.createdAt ?? toLocalDateKey(),
    checkIns: migratedCheckIns,
    branches: migratedBranches,
    adaptations: Array.isArray(raw.adaptations) ? raw.adaptations : [],
  };
}

export function normalizeMemoryInsight(raw: MemoryInsight): MemoryInsight {
  return {
    ...raw,
    lastConfirmedAt: raw.lastConfirmedAt || raw.learnedAt,
    evidenceCount: typeof raw.evidenceCount === 'number' && raw.evidenceCount > 0 ? raw.evidenceCount : 1,
  };
}

export function mergeMemoryInsight(
  existing: MemoryInsight[],
  draft: LearnedInsightDraft | undefined,
  idFactory: () => string,
  learnedAt: string = toLocalDateKey()
): MemoryInsight[] {
  if (!draft || !draft.fact || !draft.fact.trim()) return existing;
  const cleaned = draft.fact.trim();
  const normalizedKey = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (normalizedKey.length < 8) return existing;

  // Retire an outdated assumption if the user evolved past it
  const filtered = draft.supersedesMemoryId
    ? existing.filter((item) => item.id !== draft.supersedesMemoryId)
    : existing;

  // Strengthen existing matching insight instead of duplicating it
  const matchIndex = filtered.findIndex((item) => {
    const k = item.fact.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    return k === normalizedKey || k.includes(normalizedKey) || normalizedKey.includes(k);
  });

  if (matchIndex !== -1) {
    const matched = normalizeMemoryInsight(filtered[matchIndex]);
    const updated: MemoryInsight = {
      ...matched,
      fact: cleaned.length >= matched.fact.length ? cleaned : matched.fact,
      lastConfirmedAt: learnedAt,
      evidenceCount: Math.min(10, (matched.evidenceCount ?? 1) + 1),
    };
    const rest = filtered.filter((_, idx) => idx !== matchIndex);
    return [updated, ...rest].slice(0, 12);
  }

  const next: MemoryInsight = {
    id: idFactory(),
    fact: cleaned,
    category: draft.category,
    learnedAt,
    lastConfirmedAt: learnedAt,
    evidenceCount: 1,
  };
  return [next, ...filtered].slice(0, 12);
}

export function reinforceMemoryInsight(
  existing: MemoryInsight[],
  memoryId: string,
  todayKey: string = toLocalDateKey()
): MemoryInsight[] {
  return existing.map((item) => {
    if (item.id !== memoryId) return item;
    const norm = normalizeMemoryInsight(item);
    return {
      ...norm,
      lastConfirmedAt: todayKey,
      evidenceCount: Math.min(10, (norm.evidenceCount ?? 1) + 1),
    };
  });
}
