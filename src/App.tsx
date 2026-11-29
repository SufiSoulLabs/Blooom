import { useEffect, useMemo, useRef, useState } from 'react';
import { GitBranch, Menu, Plus, Sun } from 'lucide-react';
import type {
  AdaptationStyle,
  BounceBackResponse,
  Branch,
  CadenceType,
  DayPulseResponse,
  Goal,
  GoalRevisionResponse,
  PlanAdaptationResponse,
  SuggestedBranch,
  TodayPulse,
  WorkspaceData,
} from './types.ts';
import { createSeedWorkspace } from './data/seedWorkspace.ts';
import {
  REACTION_LABELS,
  calculateCurrentStreak,
  getActiveStepForGoal,
  isCheckedInToday,
  isGoalScheduledToday,
  isStreakCountingCheckIn,
  mergeMemoryInsight,
  normalizeGoalDefaults,
  normalizeMemoryInsight,
  reinforceMemoryInsight,
  toLocalDateKey,
} from './utils/streaks.ts';
import {
  computeBehavioralProfile,
  getActiveTodayPulse,
  getCurrentTimeOfDay,
} from './utils/adaptation.ts';
import { fetchWorkspace, saveWorkspace } from './services/api.ts';
import { Sidebar, type NavTab } from './components/Sidebar.tsx';
import { TodayView } from './components/TodayView.tsx';
import { PlanTuneUpView } from './components/PlanTuneUpView.tsx';
import { GoalModal, type GoalSavePayload } from './components/GoalModal.tsx';
import { ReviseGoalModal } from './components/ReviseGoalModal.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { UndoToast } from './components/UndoToast.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';

const STORAGE_KEY = 'canopy_workspace_v4';

const TAB_LABELS: Record<NavTab, string> = {
  today: 'Today',
  plan: 'Plan & Progress',
};

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createEmptyWorkspace(): WorkspaceData {
  return {
    goals: [],
    personalMemory: [],
    adaptationStyle: 'balanced',
    todayPulse: null,
    updatedAt: new Date().toISOString(),
  };
}

function normalizeWorkspace(ws: WorkspaceData): WorkspaceData {
  return {
    updatedAt: ws.updatedAt ?? new Date().toISOString(),
    goals: (ws.goals ?? []).map((g) => normalizeGoalDefaults(g)),
    personalMemory: Array.isArray(ws.personalMemory)
      ? ws.personalMemory.map((m) => normalizeMemoryInsight(m))
      : [],
    adaptationStyle: ws.adaptationStyle ?? 'balanced',
    todayPulse: getActiveTodayPulse(ws.todayPulse),
  };
}

function loadInitialLocalWorkspace(): WorkspaceData {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem('canopy_workspace_v3') ??
      localStorage.getItem('canopy_workspace_v2');
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceData;
      if (parsed && Array.isArray(parsed.goals)) {
        return normalizeWorkspace(parsed);
      }
    }
  } catch {
    // ignore storage errors
  }
  return createEmptyWorkspace();
}

interface ToastState {
  id: string;
  message: string;
  undoSnapshot?: WorkspaceData;
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceData>(loadInitialLocalWorkspace);
  const workspaceRef = useRef<WorkspaceData>(workspace);
  workspaceRef.current = workspace;
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(
    () => workspace.goals[0]?.id ?? null
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modals
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [initialGoalWish, setInitialGoalWish] = useState<string | undefined>(undefined);
  const [initialInstantDraft, setInitialInstantDraft] = useState(false);
  const [revisingGoalId, setRevisingGoalId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Undo Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  function showToast(message: string, undoSnapshot?: WorkspaceData) {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: uid('toast'), message, undoSnapshot });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 6500);
  }

  function dismissToast() {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Keyboard polish: press 'N' outside inputs to open New Goal
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (goalModalOpen || revisingGoalId || settingsOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setInitialGoalWish(undefined);
        setInitialInstantDraft(false);
        setGoalModalOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goalModalOpen, revisingGoalId, settingsOpen]);

  useEffect(() => {
    let cancelled = false;
    fetchWorkspace()
      .then((serverData) => {
        if (cancelled) return;
        if (serverData && Array.isArray(serverData.goals)) {
          const normalized = normalizeWorkspace(serverData);
          const local = workspaceRef.current;
          const serverHasData =
            normalized.goals.length > 0 || (normalized.personalMemory?.length ?? 0) > 0;
          const localHasData =
            local.goals.length > 0 || (local.personalMemory?.length ?? 0) > 0;
          const serverTime = Date.parse(normalized.updatedAt || '') || 0;
          const localTime = Date.parse(local.updatedAt || '') || 0;

          if (serverHasData && (!localHasData || serverTime > localTime)) {
            workspaceRef.current = normalized;
            setWorkspace(normalized);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
            } catch {
              // ignore storage errors
            }
            setSelectedGoalId((prev) => prev ?? normalized.goals[0]?.id ?? null);
          } else if (localHasData && localTime > serverTime) {
            // Preserve newer offline local changes by syncing them up to the server
            saveWorkspace(local).catch(() => {});
          }
        }
      })
      .catch(() => {
        // Keep local cache
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateWorkspace(
    updater: (prev: WorkspaceData) => WorkspaceData,
    toastInfo?: { message: string; undoable?: boolean }
  ) {
    const prev = workspaceRef.current;
    const next: WorkspaceData = {
      ...updater(prev),
      updatedAt: new Date().toISOString(),
    };
    workspaceRef.current = next;
    setWorkspace(next);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    saveWorkspace(next).catch(() => {});

    if (toastInfo) {
      showToast(toastInfo.message, toastInfo.undoable ? prev : undefined);
    }
  }

  function handleUndoToast() {
    if (!toast?.undoSnapshot) return;
    const restored = toast.undoSnapshot;
    dismissToast();
    updateWorkspace(() => restored);
    setSelectedGoalId(restored.goals[0]?.id ?? null);
  }

  function handleRestoreStarter() {
    const seed = createSeedWorkspace();
    updateWorkspace(() => seed, { message: 'Loaded sample workspace.', undoable: true });
    setSelectedGoalId(seed.goals[0]?.id ?? null);
  }

  function handleClearAll() {
    const empty = createEmptyWorkspace();
    updateWorkspace(() => empty, { message: 'Workspace cleared.', undoable: true });
    setSelectedGoalId(null);
  }

  function handleChangeAdaptationStyle(style: AdaptationStyle) {
    updateWorkspace(
      (prev) => ({ ...prev, adaptationStyle: style }),
      {
        message:
          style === 'curious'
            ? 'Adaptation set to Curious.'
            : style === 'close_fit'
              ? 'Adaptation set to Close Fit.'
              : 'Adaptation set to Balanced.',
      }
    );
  }

  function handleConfirmMemory(memoryId: string) {
    const todayKey = toLocalDateKey();
    updateWorkspace(
      (prev) => ({
        ...prev,
        personalMemory: reinforceMemoryInsight(prev.personalMemory ?? [], memoryId, todayKey),
      }),
      { message: 'Confirmed — Canopy will keep this in mind.' }
    );
  }

  function handleDeleteMemory(memoryId: string) {
    updateWorkspace(
      (prev) => ({
        ...prev,
        personalMemory: (prev.personalMemory ?? []).filter((m) => m.id !== memoryId),
      }),
      { message: 'Let go of that note.', undoable: true }
    );
  }

  function handleClearMemory() {
    updateWorkspace(
      (prev) => ({
        ...prev,
        personalMemory: [],
      }),
      { message: 'Personal notes cleared.', undoable: true }
    );
  }

  function handleSetTodayPulse(
    pulse: TodayPulse,
    learnedInsight?: DayPulseResponse['learnedInsight']
  ) {
    const todayKey = toLocalDateKey();
    updateWorkspace((prev) => ({
      ...prev,
      todayPulse: pulse,
      personalMemory: mergeMemoryInsight(
        prev.personalMemory ?? [],
        learnedInsight,
        () => uid('mem'),
        todayKey
      ),
    }));
  }

  function handleClearTodayPulse() {
    updateWorkspace((prev) => ({
      ...prev,
      todayPulse: null,
    }));
  }

  function handleCompleteReaction(
    goal: Goal,
    reaction: 'enjoyed' | 'steady' | 'heavy' | 'two_min',
    note?: string
  ) {
    const todayKey = toLocalDateKey();
    if (isCheckedInToday(goal.checkIns, todayKey)) return;

    const activeStep = getActiveStepForGoal(goal);
    const advancesStep = reaction !== 'two_min';

    const newCheckIn = {
      id: uid('ci'),
      date: todayKey,
      reaction,
      timeOfDay: getCurrentTimeOfDay(),
      stepId: advancesStep && activeStep.stepId ? activeStep.stepId : undefined,
      stepTitle: advancesStep ? activeStep.title : goal.twoMinuteStep,
      note,
      createdAt: new Date().toISOString(),
    };

    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goal.id) return g;

          let updatedBranches = g.branches;
          if (advancesStep && activeStep.isBranchStep && activeStep.branchId && activeStep.stepId) {
            updatedBranches = g.branches.map((b) =>
              b.id === activeStep.branchId
                ? {
                    ...b,
                    steps: b.steps.map((s) =>
                      s.id === activeStep.stepId
                        ? { ...s, completed: true, completedAt: todayKey }
                        : s
                    ),
                  }
                : b
            );
          }

          return {
            ...g,
            pausedAt: undefined,
            bounceBackDismissedDate: undefined,
            checkIns: [...g.checkIns, newCheckIn],
            branches: updatedBranches,
          };
        }),
      }),
      {
        message:
          reaction === 'two_min'
            ? `Logged 2-minute step for "${goal.title}".`
            : `Logged today’s step for "${goal.title}".`,
        undoable: true,
      }
    );
  }

  function handleUpdateTodayFeeling(goalId: string, feeling: 'enjoyed' | 'steady' | 'heavy') {
    const todayKey = toLocalDateKey();
    updateWorkspace((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== goalId) return g;
        const revIdx = [...g.checkIns]
          .reverse()
          .findIndex((c) => c.date === todayKey && isStreakCountingCheckIn(c));
        if (revIdx === -1) return g;
        const targetIdx = g.checkIns.length - 1 - revIdx;
        return {
          ...g,
          checkIns: g.checkIns.map((c, idx) =>
            idx === targetIdx ? { ...c, reaction: feeling } : c
          ),
        };
      }),
    }));
  }

  function handleUndoTodayCheckIn(goalId: string) {
    const todayKey = toLocalDateKey();
    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          const todayIdx = [...g.checkIns]
            .reverse()
            .findIndex((c) => c.date === todayKey && isStreakCountingCheckIn(c));
          if (todayIdx === -1) return g;
          const actualIdx = g.checkIns.length - 1 - todayIdx;
          const removed = g.checkIns[actualIdx];
          const remainingCheckIns = g.checkIns.filter((_, i) => i !== actualIdx);

          let updatedBranches = g.branches;
          if (removed.stepId) {
            updatedBranches = g.branches.map((b) => ({
              ...b,
              steps: b.steps.map((s) =>
                s.id === removed.stepId ? { ...s, completed: false, completedAt: undefined } : s
              ),
            }));
          }

          return {
            ...g,
            checkIns: remainingCheckIns,
            branches: updatedBranches,
          };
        }),
      }),
      { message: 'Reverted today’s check-in.' }
    );
  }

  function handleApplyAdaptation(params: {
    goalId: string;
    feedbackText: string;
    adaptation: PlanAdaptationResponse;
  }) {
    const { goalId, feedbackText, adaptation } = params;
    const todayKey = toLocalDateKey();
    const reaction = adaptation.inferredReaction ?? 'steady';

    updateWorkspace(
      (prev) => ({
        ...prev,
        personalMemory: mergeMemoryInsight(
          prev.personalMemory ?? [],
          adaptation.learnedInsight,
          () => uid('mem'),
          todayKey
        ),
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;

          const activeStep = getActiveStepForGoal(g);
          let updatedBranches = g.branches;
          let updatedRootPractice = g.rootPractice;
          let updatedCue = g.implementationIntention;
          let updatedObstacles = g.obstacles;

          if (adaptation.newObstacle) {
            updatedObstacles = [
              ...updatedObstacles,
              {
                id: uid('ob'),
                trigger: adaptation.newObstacle.trigger,
                fallback: adaptation.newObstacle.fallback,
              },
            ];
          }

          if (adaptation.updatedCue) {
            updatedCue = adaptation.updatedCue;
          }

          if (adaptation.newStep) {
            if (activeStep.isBranchStep && activeStep.branchId && activeStep.stepId) {
              updatedBranches = updatedBranches.map((b) =>
                b.id === activeStep.branchId
                  ? {
                      ...b,
                      steps: b.steps.map((s) =>
                        s.id === activeStep.stepId
                          ? {
                              ...s,
                              title: adaptation.newStep!.title,
                              detail: adaptation.newStep!.detail,
                            }
                          : s
                      ),
                    }
                  : b
              );
            } else {
              updatedRootPractice = adaptation.newStep.title;
            }
          }

          if (adaptation.newBranch) {
            const addedBranch: Branch = {
              id: uid('br'),
              title: adaptation.newBranch.branchTitle,
              theme: adaptation.newBranch.theme,
              rationale: adaptation.newBranch.rationale,
              origin: 'ai',
              createdAt: todayKey,
              steps: adaptation.newBranch.steps.map((s) => ({
                id: uid('st'),
                title: s.title,
                detail: s.detail,
                completed: false,
              })),
            };
            updatedBranches = [addedBranch, ...updatedBranches];
          }

          // Only log non-streak-counting friction notes (obstacle / no_fit) so adjusting
          // a goal or adding a backup plan never falsely marks today's step as completed.
          const updatedCheckIns =
            reaction === 'obstacle' || reaction === 'no_fit'
              ? [
                  ...g.checkIns,
                  {
                    id: uid('ci'),
                    date: todayKey,
                    reaction,
                    timeOfDay: getCurrentTimeOfDay(),
                    stepTitle: activeStep.title,
                    note: feedbackText,
                    createdAt: new Date().toISOString(),
                  },
                ]
              : g.checkIns;

          const adaptationRecord = {
            id: uid('ad'),
            date: todayKey,
            trigger: `${REACTION_LABELS[reaction]}: ${feedbackText}`,
            summary: adaptation.reply,
          };

          return {
            ...g,
            rootPractice: updatedRootPractice,
            implementationIntention: updatedCue,
            obstacles: updatedObstacles,
            branches: updatedBranches,
            checkIns: updatedCheckIns,
            adaptations: [...g.adaptations, adaptationRecord],
          };
        }),
      }),
      { message: 'Plan updated.', undoable: true }
    );
  }

  function handleApplyBounceBack(params: {
    goalId: string;
    whatGotInTheWay: string;
    bounceBack: BounceBackResponse;
  }) {
    const { goalId, whatGotInTheWay, bounceBack } = params;
    const todayKey = toLocalDateKey();

    updateWorkspace(
      (prev) => ({
        ...prev,
        personalMemory: mergeMemoryInsight(
          prev.personalMemory ?? [],
          bounceBack.learnedInsight,
          () => uid('mem'),
          todayKey
        ),
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;

          const activeStep = getActiveStepForGoal(g);
          let updatedBranches = g.branches;
          let updatedRootPractice = g.rootPractice;
          let updatedCue = g.implementationIntention;
          let updatedCadence = g.cadence;
          let updatedStatus = g.status;
          let updatedPausedAt = g.pausedAt;
          let updatedObstacles = g.obstacles;

          if (bounceBack.reentryAction === 'pause_season') {
            updatedStatus = 'paused';
            updatedPausedAt = todayKey;
          }

          if (bounceBack.newCadence) {
            updatedCadence = bounceBack.newCadence;
          }

          if (bounceBack.updatedCue) {
            updatedCue = bounceBack.updatedCue;
          }

          if (bounceBack.newStep) {
            if (activeStep.isBranchStep && activeStep.branchId && activeStep.stepId) {
              updatedBranches = updatedBranches.map((b) =>
                b.id === activeStep.branchId
                  ? {
                      ...b,
                      steps: b.steps.map((s) =>
                        s.id === activeStep.stepId
                          ? {
                              ...s,
                              title: bounceBack.newStep!.title,
                              detail: bounceBack.newStep!.detail,
                            }
                          : s
                      ),
                    }
                  : b
              );
            } else {
              updatedRootPractice = bounceBack.newStep.title;
            }
          }

          if (bounceBack.newObstacle) {
            updatedObstacles = [
              ...updatedObstacles,
              {
                id: uid('ob'),
                trigger: bounceBack.newObstacle.trigger,
                fallback: bounceBack.newObstacle.fallback,
              },
            ];
          }

          return {
            ...g,
            status: updatedStatus,
            pausedAt: updatedPausedAt,
            bounceBackDismissedDate: todayKey,
            cadence: updatedCadence,
            rootPractice: updatedRootPractice,
            implementationIntention: updatedCue,
            obstacles: updatedObstacles,
            branches: updatedBranches,
            adaptations: [
              ...g.adaptations,
              {
                id: uid('ad'),
                date: todayKey,
                trigger: `Gentle reset: ${whatGotInTheWay}`,
                summary: bounceBack.reply,
              },
            ],
          };
        }),
      }),
      { message: 'Gentle reset applied.', undoable: true }
    );
  }

  function handleDismissBounceBack(goalId: string) {
    const todayKey = toLocalDateKey();
    updateWorkspace((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === goalId ? { ...g, bounceBackDismissedDate: todayKey } : g
      ),
    }));
  }

  function handleApplyGoalRevision(
    goalId: string,
    changeRequest: string,
    revision: GoalRevisionResponse
  ) {
    const todayKey = toLocalDateKey();

    updateWorkspace(
      (prev) => ({
        ...prev,
        personalMemory: mergeMemoryInsight(
          prev.personalMemory ?? [],
          revision.learnedInsight,
          () => uid('mem'),
          todayKey
        ),
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;

          let updatedBranches = g.branches;
          if (revision.newBranch) {
            const addedBranch: Branch = {
              id: uid('br'),
              title: revision.newBranch.branchTitle,
              theme: revision.newBranch.theme,
              rationale: revision.newBranch.rationale,
              origin: 'ai',
              createdAt: todayKey,
              steps: revision.newBranch.steps.map((s) => ({
                id: uid('st'),
                title: s.title,
                detail: s.detail,
                completed: false,
              })),
            };
            updatedBranches = [addedBranch, ...updatedBranches];
          }

          let updatedObstacles = g.obstacles;
          if (revision.newObstacle) {
            updatedObstacles = [
              ...updatedObstacles,
              {
                id: uid('ob'),
                trigger: revision.newObstacle.trigger,
                fallback: revision.newObstacle.fallback,
              },
            ];
          }

          return {
            ...g,
            title: revision.title?.trim() || g.title,
            purpose: revision.purpose !== undefined ? revision.purpose : g.purpose,
            category: revision.category?.trim() || g.category,
            cadence: revision.cadence ?? g.cadence,
            rootPractice: revision.rootPractice?.trim() || g.rootPractice,
            twoMinuteStep: revision.twoMinuteStep?.trim() || g.twoMinuteStep,
            implementationIntention: revision.implementationIntention ?? g.implementationIntention,
            branches: updatedBranches,
            obstacles: updatedObstacles,
            adaptations: [
              ...g.adaptations,
              {
                id: uid('ad'),
                date: todayKey,
                trigger: `Adjusted: ${changeRequest}`,
                summary: revision.reply,
              },
            ],
          };
        }),
      }),
      { message: 'Goal plan updated.', undoable: true }
    );
  }

  function handleApplyDeepenedBranch(goalId: string, suggested: SuggestedBranch) {
    const todayKey = toLocalDateKey();
    const newBranch: Branch = {
      id: uid('br'),
      title: suggested.branchTitle,
      theme: suggested.theme,
      rationale: suggested.rationale,
      origin: 'ai',
      createdAt: todayKey,
      steps: suggested.steps.map((s) => ({
        id: uid('st'),
        title: s.title,
        detail: s.detail,
        completed: false,
      })),
    };

    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          const streakCount = g.checkIns.filter(isStreakCountingCheckIn).length;
          return {
            ...g,
            lastDeepenedAtCheckIns: streakCount,
            branches: [...g.branches, newBranch],
            adaptations: [
              ...g.adaptations,
              {
                id: uid('ad'),
                date: todayKey,
                trigger: '2-step rhythm check-in',
                summary: `Added new path "${suggested.branchTitle}" tailored to your check-in.`,
              },
            ],
          };
        }),
      }),
      { message: `Added path "${suggested.branchTitle}".`, undoable: true }
    );
  }

  function handleDismissDiscovery(goalId: string) {
    updateWorkspace((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== goalId) return g;
        return {
          ...g,
          lastDeepenedAtCheckIns: g.checkIns.filter(isStreakCountingCheckIn).length,
        };
      }),
    }));
  }

  function handleTogglePauseGoal(goalId: string) {
    const todayKey = toLocalDateKey();
    const target = workspace.goals.find((g) => g.id === goalId);
    const willPause = target?.status !== 'paused';
    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          if (g.status === 'paused') {
            return { ...g, status: 'active', pausedAt: undefined };
          }
          return { ...g, status: 'paused', pausedAt: todayKey };
        }),
      }),
      {
        message: willPause ? 'Goal moved to Pause Season.' : 'Goal resumed.',
        undoable: true,
      }
    );
  }

  function handleToggleCompleteGoal(goalId: string) {
    updateWorkspace((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              status: g.status === 'completed' ? 'active' : 'completed',
              pausedAt: undefined,
            }
          : g
      ),
    }));
  }

  function handleChangeGoalCadence(goalId: string, cadence: CadenceType) {
    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? { ...g, cadence } : g)),
      }),
      { message: 'Cadence updated.', undoable: true }
    );
  }

  function handleAddObstacle(goalId: string, payload: { trigger: string; fallback: string }) {
    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? {
                ...g,
                obstacles: [
                  ...g.obstacles,
                  { id: uid('ob'), trigger: payload.trigger, fallback: payload.fallback },
                ],
              }
            : g
        ),
      }),
      { message: 'Added backup plan.', undoable: true }
    );
  }

  function handleDeleteObstacle(goalId: string, obstacleId: string) {
    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? { ...g, obstacles: g.obstacles.filter((o) => o.id !== obstacleId) }
            : g
        ),
      }),
      { message: 'Removed backup plan.', undoable: true }
    );
  }

  function handleSaveNewGoal(data: GoalSavePayload): Goal {
    const todayKey = toLocalDateKey();
    const initialBranches: Branch[] = data.starterBranch
      ? [
          {
            id: uid('br'),
            title: data.starterBranch.branchTitle,
            theme: data.starterBranch.theme,
            rationale: data.starterBranch.rationale,
            origin: 'starter',
            createdAt: todayKey,
            steps: data.starterBranch.steps.map((s) => ({
              id: uid('st'),
              title: s.title,
              detail: s.detail,
              completed: false,
            })),
          },
        ]
      : [];

    const newGoal: Goal = {
      id: uid('goal'),
      title: data.title,
      purpose: data.purpose,
      category: data.category,
      cadence: data.cadence,
      status: 'active',
      rootPractice: data.rootPractice,
      twoMinuteStep: data.twoMinuteStep,
      implementationIntention: data.implementationIntention,
      obstacles: [],
      lastDeepenedAtCheckIns: 0,
      createdAt: todayKey,
      checkIns: [],
      branches: initialBranches,
      adaptations: [],
    };

    updateWorkspace((prev) => ({
      ...prev,
      personalMemory: mergeMemoryInsight(
        prev.personalMemory ?? [],
        data.learnedInsight,
        () => uid('mem'),
        todayKey
      ),
      goals: [newGoal, ...prev.goals],
    }));
    setSelectedGoalId(newGoal.id);
    return newGoal;
  }

  function handleDeleteGoal(goalId: string) {
    const currentGoals = workspaceRef.current.goals;
    const target = currentGoals.find((g) => g.id === goalId);
    const remaining = currentGoals.filter((g) => g.id !== goalId);
    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== goalId),
      }),
      {
        message: target ? `Deleted "${target.title}".` : 'Goal deleted.',
        undoable: true,
      }
    );
    if (selectedGoalId === goalId) {
      setSelectedGoalId(remaining[0]?.id ?? null);
    }
  }

  function handleToggleBranchStep(goalId: string, branchId: string, stepId: string) {
    updateWorkspace((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== goalId) return g;
        return {
          ...g,
          branches: g.branches.map((b) => {
            if (b.id !== branchId) return b;
            return {
              ...b,
              steps: b.steps.map((s) =>
                s.id === stepId
                  ? {
                      ...s,
                      completed: !s.completed,
                      completedAt: !s.completed ? toLocalDateKey() : undefined,
                    }
                  : s
              ),
            };
          }),
        };
      }),
    }));
  }

  function handleAdoptSuggestedBranch(goalId: string, suggested: SuggestedBranch) {
    const newBranch: Branch = {
      id: uid('br'),
      title: suggested.branchTitle,
      theme: suggested.theme,
      rationale: suggested.rationale,
      origin: 'ai',
      createdAt: toLocalDateKey(),
      steps: suggested.steps.map((s) => ({
        id: uid('st'),
        title: s.title,
        detail: s.detail,
        completed: false,
      })),
    };

    updateWorkspace(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId ? { ...g, branches: [...g.branches, newBranch] } : g
        ),
      }),
      { message: `Adopted path "${suggested.branchTitle}".`, undoable: true }
    );
  }

  const personalMemory = workspace.personalMemory ?? [];
  const adaptationStyle: AdaptationStyle = workspace.adaptationStyle ?? 'balanced';
  const activeTodayPulse = getActiveTodayPulse(workspace.todayPulse);

  const behavioralProfile = useMemo(
    () =>
      computeBehavioralProfile({
        goals: workspace.goals,
        personalMemory,
        adaptationStyle,
        todayPulse: activeTodayPulse,
      }),
    [workspace.goals, personalMemory, adaptationStyle, activeTodayPulse]
  );

  const activeGoals = workspace.goals.filter((g) => g.status === 'active');
  const scheduledToday = activeGoals.filter((g) => isGoalScheduledToday(g));
  const doneTodayCount = scheduledToday.filter((g) => isCheckedInToday(g.checkIns)).length;
  const longestActiveStreak = activeGoals.reduce(
    (max, g) => Math.max(max, calculateCurrentStreak(g.checkIns, g.cadence, undefined, g.pausedAt)),
    0
  );
  const revisingGoal = revisingGoalId
    ? workspace.goals.find((g) => g.id === revisingGoalId) ?? null
    : null;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        doneTodayCount={doneTodayCount}
        scheduledTodayCount={scheduledToday.length}
        longestActiveStreak={longestActiveStreak}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {TAB_LABELS[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => {
                setInitialGoalWish(undefined);
                setInitialInstantDraft(false);
                setGoalModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Goal</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-7 pb-24 lg:pb-7">
          {activeTab === 'today' && (
            <TodayView
              goals={workspace.goals}
              personalMemory={personalMemory}
              behavioralBrief={behavioralProfile.promptBrief}
              todayPulse={activeTodayPulse}
              onSetTodayPulse={handleSetTodayPulse}
              onClearTodayPulse={handleClearTodayPulse}
              onCompleteReaction={handleCompleteReaction}
              onUpdateTodayFeeling={handleUpdateTodayFeeling}
              onUndoTodayCheckIn={handleUndoTodayCheckIn}
              onApplyAdaptation={handleApplyAdaptation}
              onApplyBounceBack={handleApplyBounceBack}
              onDismissBounceBack={handleDismissBounceBack}
              onApplyDeepenedBranch={handleApplyDeepenedBranch}
              onDismissDiscovery={handleDismissDiscovery}
              onPauseGoal={handleTogglePauseGoal}
              onOpenPlanForGoal={(goalId) => {
                setSelectedGoalId(goalId);
                setActiveTab('plan');
              }}
              onOpenNewGoal={() => {
                setInitialGoalWish(undefined);
                setInitialInstantDraft(false);
                setGoalModalOpen(true);
              }}
              onStartWithWish={(wish, instantDraft = false) => {
                setInitialGoalWish(wish);
                setInitialInstantDraft(instantDraft);
                setGoalModalOpen(true);
              }}
              onLoadSampleWorkspace={handleRestoreStarter}
            />
          )}

          {activeTab === 'plan' && (
            <PlanTuneUpView
              goals={workspace.goals}
              personalMemory={personalMemory}
              behavioralBrief={behavioralProfile.promptBrief}
              selectedGoalId={selectedGoalId}
              onSelectGoal={setSelectedGoalId}
              onOpenReviseGoal={(goal) => setRevisingGoalId(goal.id)}
              onDeleteGoal={handleDeleteGoal}
              onTogglePauseGoal={handleTogglePauseGoal}
              onToggleCompleteGoal={handleToggleCompleteGoal}
              onChangeGoalCadence={handleChangeGoalCadence}
              onToggleBranchStep={handleToggleBranchStep}
              onAdoptSuggestedBranch={handleAdoptSuggestedBranch}
              onAddObstacle={handleAddObstacle}
              onApplyAdaptation={handleApplyAdaptation}
              onDeleteObstacle={handleDeleteObstacle}
              onOpenNewGoal={() => {
                setInitialGoalWish(undefined);
                setInitialInstantDraft(false);
                setGoalModalOpen(true);
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Quick-Return Bar for 3-second thumb check-ins */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-3 py-1.5"
      >
        <div className="grid grid-cols-3 gap-1 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
              activeTab === 'today' ? 'text-emerald-800 bg-emerald-50/80' : 'text-slate-500'
            }`}
          >
            <Sun className="h-4 w-4" />
            <span>Today</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('plan')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
              activeTab === 'plan' ? 'text-emerald-800 bg-emerald-50/80' : 'text-slate-500'
            }`}
          >
            <GitBranch className="h-4 w-4" />
            <span>Plan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInitialGoalWish(undefined);
              setInitialInstantDraft(false);
              setGoalModalOpen(true);
            }}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 hover:text-emerald-800 transition-colors"
          >
            <Plus className="h-4 w-4 text-emerald-700" />
            <span>New Goal</span>
          </button>
        </div>
      </nav>

      {goalModalOpen && (
        <GoalModal
          initialWish={initialGoalWish}
          initialInstantDraft={initialInstantDraft}
          personalMemory={personalMemory}
          behavioralBrief={behavioralProfile.promptBrief}
          onClose={() => {
            setGoalModalOpen(false);
            setInitialGoalWish(undefined);
            setInitialInstantDraft(false);
          }}
          onSave={handleSaveNewGoal}
          onLogFirstWin={(goal) =>
            handleCompleteReaction(goal, 'two_min', 'Day-1 quick 2-minute start')
          }
        />
      )}

      {revisingGoal && (
        <ReviseGoalModal
          goal={revisingGoal}
          personalMemory={personalMemory}
          behavioralBrief={behavioralProfile.promptBrief}
          onClose={() => setRevisingGoalId(null)}
          onApplyRevision={handleApplyGoalRevision}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          personalMemory={personalMemory}
          adaptationStyle={adaptationStyle}
          onChangeAdaptationStyle={handleChangeAdaptationStyle}
          onConfirmMemory={handleConfirmMemory}
          onDeleteMemory={handleDeleteMemory}
          onClearMemory={handleClearMemory}
          onClose={() => setSettingsOpen(false)}
          onRestoreStarter={handleRestoreStarter}
          onClearAll={handleClearAll}
        />
      )}

      <OfflineIndicator />

      {toast && (
        <UndoToast
          message={toast.message}
          canUndo={Boolean(toast.undoSnapshot)}
          onUndo={handleUndoToast}
          onDismiss={dismissToast}
        />
      )}
    </div>
  );
}
