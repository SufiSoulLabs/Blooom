import type {
  BounceBackResponse,
  DayPulseResponse,
  DayZeroBlueprint,
  Goal,
  GoalRevisionResponse,
  IntakeChecklistStep,
  IntakeHistoryEntry,
  MemoryInsight,
  PlanAdaptationResponse,
  SuggestedBranch,
  WeeklyTuneUpResponse,
  WorkspaceData,
} from '../types.ts';
import {
  localBounceBack,
  localDayPulse,
  localDeepenChecklistStep,
  localEvolvingBranches,
  localGoalBlueprint,
  localGoalRevision,
  localIntakeChecklistStep,
  localPlanAdaptation,
  localWeeklyTuneUp,
} from './localGuidance.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const IS_STATIC_BUILD = import.meta.env.VITE_STATIC_MODE === 'true' && !API_BASE;

let detectedNoBackend = IS_STATIC_BUILD;

function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

async function postGuidance<T>(
  path: string,
  payload: unknown,
  extract: (data: Record<string, unknown>) => T,
  fallbackError: string,
  localFallback: () => T
): Promise<T> {
  if (detectedNoBackend) {
    return localFallback();
  }

  try {
    const res = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const contentType = res.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');

    // Static hosts (e.g., GitHub Pages) return 404/405 HTML for /api/* routes
    if (!isJson && (res.status === 404 || res.status === 405)) {
      detectedNoBackend = true;
      return localFallback();
    }

    const data = (isJson ? await res.json().catch(() => ({})) : {}) as Record<string, unknown>;
    if (!res.ok) {
      const serverErr = typeof data.error === 'string' ? data.error : '';
      if (!serverErr && (res.status === 404 || res.status === 405)) {
        detectedNoBackend = true;
        return localFallback();
      }
      throw new Error(serverErr || fallbackError);
    }

    return extract(data);
  } catch (err) {
    // Only fall back on network-level failures (offline / no backend), not real server API errors
    if (err instanceof TypeError) {
      return localFallback();
    }
    throw err;
  }
}

export async function fetchWorkspace(): Promise<WorkspaceData | null> {
  if (detectedNoBackend) return null;

  try {
    const res = await fetch(apiUrl('/api/workspace'));
    const contentType = res.headers.get('content-type') ?? '';
    if (!res.ok || !contentType.includes('application/json')) {
      if (res.status === 404 || res.status === 405) {
        detectedNoBackend = true;
      }
      return null;
    }
    const data = await res.json();
    return data.workspace ?? null;
  } catch {
    return null;
  }
}

export async function saveWorkspace(workspace: WorkspaceData): Promise<void> {
  if (detectedNoBackend) return;

  const res = await fetch(apiUrl('/api/workspace'), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspace }),
  });
  if (!res.ok) {
    if (res.status === 404 || res.status === 405) {
      detectedNoBackend = true;
      return;
    }
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to persist workspace.');
  }
}

export async function requestDayPulse(params: {
  message: string;
  goals: Array<Goal & { doneToday?: boolean }>;
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
  currentHour?: number;
}): Promise<DayPulseResponse> {
  return postGuidance(
    '/api/guidance/day-pulse',
    params,
    (data) => data.pulse as DayPulseResponse,
    'Could not check in on today’s vibe right now.',
    () => localDayPulse(params)
  );
}

export async function requestIntakeChecklistStep(params: {
  goalWish: string;
  history: IntakeHistoryEntry[];
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
}): Promise<IntakeChecklistStep> {
  return postGuidance(
    '/api/guidance/intake-step',
    params,
    (data) => data.step as IntakeChecklistStep,
    'Could not prepare the next checklist step.',
    () => localIntakeChecklistStep(params)
  );
}

export async function requestGoalBlueprint(params: {
  goalWish: string;
  history: IntakeHistoryEntry[];
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
}): Promise<DayZeroBlueprint> {
  return postGuidance(
    '/api/guidance/architect',
    params,
    (data) => data.blueprint as DayZeroBlueprint,
    'Could not draft your plan.',
    () => localGoalBlueprint(params)
  );
}

export async function requestPlanAdaptation(params: {
  goal: Goal;
  currentStepTitle: string;
  feedbackText: string;
  contextHint?: 'general_daily_feedback' | 'obstacle_playbook';
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
}): Promise<PlanAdaptationResponse> {
  return postGuidance(
    '/api/guidance/adapt',
    params,
    (data) => data.adaptation as PlanAdaptationResponse,
    'Could not adapt your plan right now.',
    () => localPlanAdaptation(params)
  );
}

export async function requestGoalRevision(params: {
  goal: Goal;
  changeRequest: string;
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
}): Promise<GoalRevisionResponse> {
  return postGuidance(
    '/api/guidance/revise',
    params,
    (data) => data.revision as GoalRevisionResponse,
    'Could not update your goal right now.',
    () => localGoalRevision(params)
  );
}

export async function requestBounceBack(params: {
  goal: Goal;
  missedDays: number;
  whatGotInTheWay: string;
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
}): Promise<BounceBackResponse> {
  return postGuidance(
    '/api/guidance/bounce-back',
    params,
    (data) => data.bounceBack as BounceBackResponse,
    'Could not craft a gentle reset right now.',
    () => localBounceBack(params)
  );
}

export async function requestDeepenChecklistStep(params: {
  goal: Goal;
  history: IntakeHistoryEntry[];
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
}): Promise<IntakeChecklistStep> {
  return postGuidance(
    '/api/guidance/deepen-step',
    params,
    (data) => data.step as IntakeChecklistStep,
    'Could not load follow-up checklist.',
    () => localDeepenChecklistStep(params)
  );
}

export async function requestEvolvingBranches(params: {
  goal: Goal;
  currentStreak: number;
  bestStreak: number;
  discoveryHistory?: IntakeHistoryEntry[];
  directionText?: string;
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
}): Promise<SuggestedBranch[]> {
  return postGuidance(
    '/api/guidance/branches',
    params,
    (data) => (data.branches as SuggestedBranch[]) ?? [],
    'Could not generate branch suggestions.',
    () => localEvolvingBranches(params)
  );
}

export async function requestWeeklyTuneUp(params: {
  weeklyStats: {
    activeCount: number;
    targetSessions: number;
    completedSessions: number;
    enjoyedCount: number;
    twoMinSessions: number;
    obstacleOrNoFitCount: number;
  };
  goalsSnapshot: Array<{
    id: string;
    title: string;
    cadence: string;
    currentStreak: number;
    recentCheckIns: number;
    recentTwoMinCount: number;
    recentReactions: string[];
    recentNotes: string[];
    obstacleCount: number;
    branchCount: number;
  }>;
  personalMemory?: MemoryInsight[];
  behavioralBrief?: string;
}): Promise<WeeklyTuneUpResponse> {
  return postGuidance(
    '/api/guidance/tuneup',
    params,
    (data) => data.tuneup as WeeklyTuneUpResponse,
    'Could not run Weekly Tune-Up.',
    () => localWeeklyTuneUp(params)
  );
}
