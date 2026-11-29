import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Check,
  Compass,
  Flame,
  MessageSquare,
  MoreHorizontal,
  Pause,
  PauseCircle,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sprout,
  Sunrise,
  Timer,
  X,
} from 'lucide-react';
import type {
  BounceBackResponse,
  DayPulseResponse,
  Goal,
  IntakeChecklistStep,
  IntakeHistoryEntry,
  MemoryInsight,
  PlanAdaptationResponse,
  SuggestedBranch,
  TodayPulse,
} from '../types.ts';
import {
  calculateBestStreak,
  calculateCurrentStreak,
  formatCadenceLabel,
  getActiveStepForGoal,
  getMissedDaysForBounceBack,
  isCheckedInToday,
  isGoalScheduledToday,
  isStreakCountingCheckIn,
  shouldPromptDiscoveryCheckIn,
  toLocalDateKey,
} from '../utils/streaks.ts';
import {
  getRecentHeavyCountForGoal,
  getTimeGreeting,
} from '../utils/adaptation.ts';
import { buildAdaptationDiff, buildBounceBackDiff } from '../utils/planDiff.ts';
import { downloadGoalCalendarIcs } from '../utils/calendar.ts';
import {
  requestBounceBack,
  requestDayPulse,
  requestDeepenChecklistStep,
  requestEvolvingBranches,
  requestPlanAdaptation,
} from '../services/api.ts';
import { ChecklistStepFields } from './ChecklistStepFields.tsx';
import { PlanChangePreview } from './PlanChangePreview.tsx';
import { ThinkingSteps } from './ThinkingSteps.tsx';
import { WelcomeCanvas } from './WelcomeCanvas.tsx';

interface TodayViewProps {
  goals: Goal[];
  personalMemory: MemoryInsight[];
  behavioralBrief: string;
  todayPulse: TodayPulse | null;
  onSetTodayPulse: (pulse: TodayPulse, learnedInsight?: DayPulseResponse['learnedInsight']) => void;
  onClearTodayPulse: () => void;
  onCompleteReaction: (
    goal: Goal,
    reaction: 'enjoyed' | 'steady' | 'heavy' | 'two_min',
    note?: string
  ) => void;
  onUpdateTodayFeeling: (goalId: string, feeling: 'enjoyed' | 'steady' | 'heavy') => void;
  onUndoTodayCheckIn: (goalId: string) => void;
  onApplyAdaptation: (params: {
    goalId: string;
    feedbackText: string;
    adaptation: PlanAdaptationResponse;
  }) => void;
  onApplyBounceBack: (params: {
    goalId: string;
    whatGotInTheWay: string;
    bounceBack: BounceBackResponse;
  }) => void;
  onDismissBounceBack: (goalId: string) => void;
  onApplyDeepenedBranch: (goalId: string, suggested: SuggestedBranch) => void;
  onDismissDiscovery: (goalId: string) => void;
  onPauseGoal: (goalId: string) => void;
  onOpenPlanForGoal: (goalId: string) => void;
  onOpenNewGoal: () => void;
  onStartWithWish: (wish: string, instantDraft?: boolean) => void;
  onLoadSampleWorkspace: () => void;
}

interface CompletedDiscoverySnapshot {
  step: IntakeChecklistStep;
  selectedIds: string[];
  customNote: string;
  historyEntry: IntakeHistoryEntry;
}

export function TodayView({
  goals,
  personalMemory,
  behavioralBrief,
  todayPulse,
  onSetTodayPulse,
  onClearTodayPulse,
  onCompleteReaction,
  onUpdateTodayFeeling,
  onUndoTodayCheckIn,
  onApplyAdaptation,
  onApplyBounceBack,
  onDismissBounceBack,
  onApplyDeepenedBranch,
  onDismissDiscovery,
  onPauseGoal,
  onOpenPlanForGoal,
  onOpenNewGoal,
  onStartWithWish,
  onLoadSampleWorkspace,
}: TodayViewProps) {
  // Whole-day ephemeral pulse state
  const [pulseInput, setPulseInput] = useState('');
  const [loadingPulse, setLoadingPulse] = useState(false);
  const [pulseError, setPulseError] = useState<string | null>(null);
  const [pendingPulseChange, setPendingPulseChange] = useState<{
    goalId: string;
    feedbackText: string;
    adaptation: PlanAdaptationResponse;
  } | null>(null);

  // Per-goal secondary "More" menu
  const [moreGoalId, setMoreGoalId] = useState<string | null>(null);

  // Open-ended free-text response panel + Before/After preview
  const [adaptGoalId, setAdaptGoalId] = useState<string | null>(null);
  const [adaptFeedback, setAdaptFeedback] = useState('');
  const [adapting, setAdapting] = useState(false);
  const [adaptError, setAdaptError] = useState<string | null>(null);
  const [pendingAdaptation, setPendingAdaptation] = useState<{
    goalId: string;
    feedbackText: string;
    adaptation: PlanAdaptationResponse;
  } | null>(null);
  const [adaptReplies, setAdaptReplies] = useState<Record<string, string>>({});

  // Gentle Bounce-Back state + Before/After preview
  const [bounceGoalId, setBounceGoalId] = useState<string | null>(null);
  const [bounceInput, setBounceInput] = useState('');
  const [loadingBounce, setLoadingBounce] = useState(false);
  const [bounceError, setBounceError] = useState<string | null>(null);
  const [pendingBounceBack, setPendingBounceBack] = useState<{
    goalId: string;
    whatGotInTheWay: string;
    bounceBack: BounceBackResponse;
  } | null>(null);

  // Occasional 2-step evolving checklist check-in
  const [discoveryGoalId, setDiscoveryGoalId] = useState<string | null>(null);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [discoveryCompletedSteps, setDiscoveryCompletedSteps] = useState<
    CompletedDiscoverySnapshot[]
  >([]);
  const [discoveryCurrentStep, setDiscoveryCurrentStep] = useState<IntakeChecklistStep | null>(
    null
  );
  const [discoverySelectedIds, setDiscoverySelectedIds] = useState<string[]>([]);
  const [discoveryCustomNote, setDiscoveryCustomNote] = useState('');
  const [discoveryBranches, setDiscoveryBranches] = useState<SuggestedBranch[]>([]);
  const [evolvingDiscovery, setEvolvingDiscovery] = useState(false);

  // Backup Plans quick peek drawer (managed in Plan & Progress)
  const [playbookGoalId, setPlaybookGoalId] = useState<string | null>(null);

  // Compact 2-minute launch timer
  const [timerGoalId, setTimerGoalId] = useState<string | null>(null);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(120);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning || !timerGoalId) return;
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerGoalId]);

  if (goals.length === 0) {
    return (
      <WelcomeCanvas
        onStartWithWish={onStartWithWish}
        onLoadSampleWorkspace={onLoadSampleWorkspace}
      />
    );
  }

  const todayKey = toLocalDateKey();
  const greeting = getTimeGreeting();
  const activeGoals = goals.filter((g) => g.status === 'active');
  const pausedGoals = goals.filter((g) => g.status === 'paused');
  const todayGoals = activeGoals.filter((g) => isGoalScheduledToday(g, todayKey));
  const doneTodayCount = todayGoals.filter((g) => isCheckedInToday(g.checkIns, todayKey)).length;
  const activeStreaksCount = activeGoals.filter(
    (g) => calculateCurrentStreak(g.checkIns, g.cadence, todayKey, g.pausedAt) > 0
  ).length;

  const isLightDay = todayPulse?.mode === 'light';
  const pulseFocusGoal = todayPulse?.focusGoalId
    ? todayGoals.find((g) => g.id === todayPulse.focusGoalId && !isCheckedInToday(g.checkIns, todayKey))
    : undefined;
  const pulseChangeGoal = pendingPulseChange
    ? goals.find((g) => g.id === pendingPulseChange.goalId) ?? null
    : null;

  // Order open goals ahead of completed goals, with today's spotlighted goal first
  const orderedTodayGoals = [...todayGoals].sort((a, b) => {
    const aDone = isCheckedInToday(a.checkIns, todayKey) ? 1 : 0;
    const bDone = isCheckedInToday(b.checkIns, todayKey) ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    if (pulseFocusGoal) {
      if (a.id === pulseFocusGoal.id) return -1;
      if (b.id === pulseFocusGoal.id) return 1;
    }
    return 0;
  });

  function toggleTimer(goalId: string) {
    if (timerGoalId === goalId) {
      setTimerRunning((r) => !r);
    } else {
      setTimerGoalId(goalId);
      setTimerSecondsLeft(120);
      setTimerRunning(true);
    }
  }

  function formatTimer(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async function handleSubmitDayPulse(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = pulseInput.trim();
    if (!trimmed) return;
    setLoadingPulse(true);
    setPulseError(null);
    setPendingPulseChange(null);

    try {
      const res = await requestDayPulse({
        message: trimmed,
        goals: activeGoals.map((g) => ({
          ...g,
          doneToday: isCheckedInToday(g.checkIns, todayKey),
        })),
        personalMemory,
        behavioralBrief,
        currentHour: new Date().getHours(),
      });

      onSetTodayPulse(
        {
          date: todayKey,
          userNote: trimmed,
          reply: res.reply,
          mode: res.mode,
          focusGoalId: res.focusGoalId,
          focusReason: res.focusReason,
        },
        res.learnedInsight
      );

      if (res.proposedGoalChange?.goalId && res.proposedGoalChange.adaptation) {
        setPendingPulseChange({
          goalId: res.proposedGoalChange.goalId,
          feedbackText: trimmed,
          adaptation: res.proposedGoalChange.adaptation,
        });
      }
      setPulseInput('');
    } catch (err) {
      setPulseError(err instanceof Error ? err.message : 'Unable to tune today right now.');
    } finally {
      setLoadingPulse(false);
    }
  }

  function toggleAdaptPanel(goalId: string, prefill?: string) {
    if (adaptGoalId === goalId && !prefill) {
      setAdaptGoalId(null);
      setPendingAdaptation(null);
      return;
    }
    setAdaptGoalId(goalId);
    setAdaptFeedback(prefill ?? '');
    setAdaptError(null);
    setPendingAdaptation(null);
  }

  async function handlePreviewAdaptation(e: React.FormEvent, goal: Goal, stepTitle: string) {
    e.preventDefault();
    if (!adaptFeedback.trim()) return;
    setAdapting(true);
    setAdaptError(null);

    try {
      const trimmed = adaptFeedback.trim();
      const adaptation = await requestPlanAdaptation({
        goal,
        currentStepTitle: stepTitle,
        feedbackText: trimmed,
        contextHint: 'general_daily_feedback',
        personalMemory,
        behavioralBrief,
      });

      setPendingAdaptation({
        goalId: goal.id,
        feedbackText: trimmed,
        adaptation,
      });
    } catch (err) {
      setAdaptError(err instanceof Error ? err.message : 'Unable to adapt your plan right now.');
    } finally {
      setAdapting(false);
    }
  }

  function handleConfirmAdaptation() {
    if (!pendingAdaptation) return;
    onApplyAdaptation(pendingAdaptation);
    setAdaptReplies((prev) => ({
      ...prev,
      [pendingAdaptation.goalId]: pendingAdaptation.adaptation.reply,
    }));
    setPendingAdaptation(null);
    setAdaptGoalId(null);
    setAdaptFeedback('');
  }

  async function handlePreviewBounceBack(e: React.FormEvent, goal: Goal, missedDays: number) {
    e.preventDefault();
    if (!bounceInput.trim()) return;
    setLoadingBounce(true);
    setBounceError(null);

    try {
      const trimmed = bounceInput.trim();
      const bounceBack = await requestBounceBack({
        goal,
        missedDays,
        whatGotInTheWay: trimmed,
        personalMemory,
        behavioralBrief,
      });
      setPendingBounceBack({
        goalId: goal.id,
        whatGotInTheWay: trimmed,
        bounceBack,
      });
    } catch (err) {
      setBounceError(
        err instanceof Error ? err.message : 'Unable to prepare a gentle reset right now.'
      );
    } finally {
      setLoadingBounce(false);
    }
  }

  function handleConfirmBounceBack() {
    if (!pendingBounceBack) return;
    onApplyBounceBack(pendingBounceBack);
    setAdaptReplies((prev) => ({
      ...prev,
      [pendingBounceBack.goalId]: pendingBounceBack.bounceBack.reply,
    }));
    setPendingBounceBack(null);
    setBounceGoalId(null);
    setBounceInput('');
  }

  async function handleStartDiscovery(goal: Goal) {
    setDiscoveryGoalId(goal.id);
    setDiscoveryLoading(true);
    setDiscoveryError(null);
    setDiscoveryCompletedSteps([]);
    setDiscoveryCurrentStep(null);
    setDiscoverySelectedIds([]);
    setDiscoveryCustomNote('');
    setDiscoveryBranches([]);

    try {
      const step = await requestDeepenChecklistStep({
        goal,
        history: [],
        personalMemory,
        behavioralBrief,
      });
      setDiscoveryCurrentStep(step);
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Could not load follow-up checklist.');
    } finally {
      setDiscoveryLoading(false);
    }
  }

  function toggleDiscoveryOption(optionId: string) {
    if (!discoveryCurrentStep) return;
    if (discoveryCurrentStep.selectionMode === 'single') {
      setDiscoverySelectedIds((prev) => (prev.includes(optionId) ? [] : [optionId]));
    } else {
      setDiscoverySelectedIds((prev) =>
        prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId]
      );
    }
  }

  function handleDiscoveryBack() {
    if (discoveryCompletedSteps.length === 0) return;
    const prevSnap = discoveryCompletedSteps[discoveryCompletedSteps.length - 1];
    setDiscoveryCompletedSteps((prev) => prev.slice(0, -1));
    setDiscoveryCurrentStep(prevSnap.step);
    setDiscoverySelectedIds(prevSnap.selectedIds);
    setDiscoveryCustomNote(prevSnap.customNote);
    setDiscoveryError(null);
  }

  async function handleAdvanceDiscovery(e: React.FormEvent, goal: Goal) {
    e.preventDefault();
    if (!discoveryCurrentStep) return;

    const selectedLabels = discoveryCurrentStep.items
      .filter((item) => discoverySelectedIds.includes(item.id))
      .map((item) => item.label);
    const trimmedNote = discoveryCustomNote.trim();
    if (selectedLabels.length === 0 && !trimmedNote) return;

    const entry: IntakeHistoryEntry = {
      question: discoveryCurrentStep.question,
      selectedItems: selectedLabels,
      ...(trimmedNote ? { customNote: trimmedNote } : {}),
    };
    const updatedHistory = [...discoveryCompletedSteps.map((s) => s.historyEntry), entry];

    if (!discoveryCurrentStep.readyToDraft) {
      setDiscoveryLoading(true);
      setDiscoveryError(null);
      try {
        const nextStep = await requestDeepenChecklistStep({
          goal,
          history: updatedHistory,
          personalMemory,
          behavioralBrief,
        });
        setDiscoveryCompletedSteps((prev) => [
          ...prev,
          {
            step: discoveryCurrentStep,
            selectedIds: discoverySelectedIds,
            customNote: discoveryCustomNote,
            historyEntry: entry,
          },
        ]);
        setDiscoveryCurrentStep(nextStep);
        setDiscoverySelectedIds([]);
        setDiscoveryCustomNote('');
      } catch (err) {
        setDiscoveryError(
          err instanceof Error ? err.message : 'Unable to load the next check-in checklist.'
        );
      } finally {
        setDiscoveryLoading(false);
      }
      return;
    }

    setEvolvingDiscovery(true);
    setDiscoveryError(null);
    try {
      const streak = calculateCurrentStreak(goal.checkIns, goal.cadence, todayKey, goal.pausedAt);
      const best = calculateBestStreak(goal.checkIns, goal.cadence);
      const branches = await requestEvolvingBranches({
        goal,
        currentStreak: streak,
        bestStreak: best,
        discoveryHistory: updatedHistory,
        personalMemory,
        behavioralBrief,
      });
      setDiscoveryBranches(branches);
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Unable to evolve your plan right now.');
    } finally {
      setEvolvingDiscovery(false);
    }
  }

  const canAdvanceDiscovery =
    discoverySelectedIds.length > 0 || discoveryCustomNote.trim().length > 0;

  return (
    <div className="space-y-8">
      {/* Header + Ephemeral Today Pulse */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {greeting}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  {doneTodayCount}
                </span>{' '}
                of{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  {todayGoals.length}
                </span>{' '}
                done today
              </span>
              {activeStreaksCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700">
                      {activeStreaksCount}
                    </span>{' '}
                    in rhythm
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Whole-Day Free-Text Pulse Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
          <form onSubmit={handleSubmitDayPulse} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={pulseInput}
              onChange={(e) => setPulseInput(e.target.value)}
              disabled={loadingPulse}
              aria-label="Tell Canopy how today feels"
              placeholder="How’s today feeling? Tell Canopy your energy, schedule, or anything on your mind..."
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <button
              type="submit"
              disabled={loadingPulse || !pulseInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>{loadingPulse ? 'Tuning today...' : 'Tune Today'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          {loadingPulse && (
            <ThinkingSteps
              compact
              phases={[
                'Reading how today feels...',
                'Adjusting today’s pace without changing long-term plans...',
              ]}
            />
          )}

          {pulseError && (
            <div className="bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5 text-xs text-rose-800">
              {pulseError}
            </div>
          )}

          {todayPulse && (
            <div className="canopy-fade-up pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-500">
                  <span className="font-semibold text-emerald-800">
                    {todayPulse.mode === 'light'
                      ? 'Light Day Mode'
                      : todayPulse.mode === 'stretch'
                        ? 'High-Energy Day'
                        : 'Today’s Pace'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Just for today (resets tomorrow)</span>
                </div>
                <p className="text-slate-700 leading-relaxed">{todayPulse.reply}</p>
                {pulseFocusGoal && todayPulse.focusReason && (
                  <p className="text-emerald-900 font-medium pt-0.5">
                    Start here: {pulseFocusGoal.title} — {todayPulse.focusReason}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onClearTodayPulse();
                  setPendingPulseChange(null);
                }}
                aria-label="Reset today’s pace"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          )}

          {pendingPulseChange && pulseChangeGoal && (
            <PlanChangePreview
              title={`Proposed update for "${pulseChangeGoal.title}"`}
              reply={pendingPulseChange.adaptation.reply}
              diffs={buildAdaptationDiff(pulseChangeGoal, pendingPulseChange.adaptation)}
              learnedInsight={pendingPulseChange.adaptation.learnedInsight}
              personalMemory={personalMemory}
              applyLabel="Apply to Plan"
              discardLabel="Keep for Today Only"
              onApply={() => {
                onApplyAdaptation(pendingPulseChange);
                setPendingPulseChange(null);
              }}
              onDiscard={() => setPendingPulseChange(null)}
            />
          )}
        </div>
      </section>

      {/* Today Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {orderedTodayGoals.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              {activeGoals.length === 0
                ? 'All your goals are paused or completed. Start something new whenever you’re ready.'
                : 'You are caught up on all scheduled goals for today.'}
            </p>
            {activeGoals.length === 0 && (
              <button
                type="button"
                onClick={onOpenNewGoal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Goal</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {orderedTodayGoals.map((goal) => {
              const streak = calculateCurrentStreak(goal.checkIns, goal.cadence, todayKey, goal.pausedAt);
              const todayCheckIn = goal.checkIns.find(
                (c) => c.date === todayKey && isStreakCountingCheckIn(c)
              );
              const doneToday = Boolean(todayCheckIn);
              const activeStep = getActiveStepForGoal(goal);
              const missedDays = getMissedDaysForBounceBack(goal, todayKey);
              const recentHeavyCount = getRecentHeavyCountForGoal(goal, todayKey);
              const isSpotlighted = pulseFocusGoal?.id === goal.id;
              const isMoreOpen = moreGoalId === goal.id;
              const isTimerActive = timerGoalId === goal.id;
              const isAdaptOpen = adaptGoalId === goal.id;
              const isBounceOpen = bounceGoalId === goal.id;
              const isPlaybookOpen = playbookGoalId === goal.id;
              const showDiscoveryPrompt = shouldPromptDiscoveryCheckIn(goal);
              const isDiscoveryOpen = discoveryGoalId === goal.id;
              const latestReply = adaptReplies[goal.id];
              const latestAdaptation =
                goal.adaptations.length > 0
                  ? goal.adaptations[goal.adaptations.length - 1]
                  : null;

              const goalPendingAdaptation =
                pendingAdaptation && pendingAdaptation.goalId === goal.id
                  ? pendingAdaptation
                  : null;
              const goalPendingBounce =
                pendingBounceBack && pendingBounceBack.goalId === goal.id
                  ? pendingBounceBack
                  : null;

              return (
                <div
                  key={goal.id}
                  className={`px-6 transition-colors ${
                    doneToday ? 'py-4 space-y-3 bg-slate-50/35' : 'py-5 space-y-4'
                  } ${isSpotlighted ? 'bg-emerald-50/35' : ''}`}
                >
                  {/* Top Row: Clear Content + Focused Actions */}
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{goal.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatCadenceLabel(goal.cadence)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-slate-700">
                          <Flame className={`h-3.5 w-3.5 ${streak > 0 ? 'text-amber-600' : 'text-slate-300'}`} />
                          {streak}d
                        </span>
                        {isSpotlighted && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-700">Suggested next</span>
                          </>
                        )}
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => onOpenPlanForGoal(goal.id)}
                          className={`font-display font-semibold text-left transition-colors ${
                            doneToday
                              ? 'text-base text-slate-700 hover:text-emerald-800'
                              : 'text-lg text-slate-900 hover:text-emerald-800'
                          }`}
                        >
                          {goal.title}
                        </button>
                      </div>

                      {!doneToday && (
                        <>
                          <div className="pt-1">
                            <div className="text-xs text-slate-500">
                              {isLightDay
                                ? 'Light 2-minute option for today'
                                : activeStep.isBranchStep && activeStep.branchTitle
                                  ? `Today’s step · ${activeStep.branchTitle}`
                                  : 'Today’s step'}
                            </div>
                            <div className="text-sm font-medium text-slate-900 mt-0.5">
                              {isLightDay ? goal.twoMinuteStep : activeStep.title}
                            </div>
                          </div>

                          <p className="text-xs text-slate-500">
                            {goal.implementationIntention.cue} · {goal.implementationIntention.when} ·{' '}
                            {goal.implementationIntention.where}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Streamlined Primary Action Controls */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!doneToday ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setTimerRunning(false);
                              setTimerGoalId(null);
                              onCompleteReaction(goal, 'steady');
                            }}
                            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                              isLightDay
                                ? 'text-slate-700 bg-white border border-slate-200 hover:bg-slate-50'
                                : 'text-white bg-emerald-700 hover:bg-emerald-800'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Done</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setTimerRunning(false);
                              setTimerGoalId(null);
                              onCompleteReaction(goal, 'two_min');
                            }}
                            title={goal.twoMinuteStep}
                            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                              isLightDay
                                ? 'text-white bg-emerald-700 hover:bg-emerald-800'
                                : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                            }`}
                          >
                            Just 2 min
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleAdaptPanel(goal.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              isAdaptOpen
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Adjust</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="canopy-fade-up inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg whitespace-nowrap">
                            <Check className="h-3.5 w-3.5" />
                            <span>
                              {todayCheckIn?.reaction === 'two_min'
                                ? '2-Min Step Done'
                                : 'Done Today'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onUndoTodayCheckIn(goal.id)}
                            title="Undo today’s check-in"
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Undo</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleAdaptPanel(goal.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              isAdaptOpen
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Adjust</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setMoreGoalId((prev) => (prev === goal.id ? null : goal.id))}
                        aria-label="More options"
                        title="Timer, backup plans, calendar, pause"
                        className={`p-2 rounded-lg border transition-colors ${
                          isMoreOpen
                            ? 'border-slate-400 bg-slate-100 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Weightless 1-Tap Post-Check-In Feeling Pulse (teaches Canopy gently with every step) */}
                  {doneToday && todayCheckIn && todayCheckIn.reaction !== 'two_min' && (
                    <div className="canopy-fade-up flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 border border-slate-200/80 rounded-lg px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-xs text-slate-600">How did that feel?</span>
                        <div className="inline-flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-lg">
                          {(
                            [
                              { id: 'enjoyed', label: 'Energizing' },
                              { id: 'steady', label: 'Steady' },
                              { id: 'heavy', label: 'Felt heavy' },
                            ] as const
                          ).map((opt) => {
                            const active = todayCheckIn.reaction === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => onUpdateTodayFeeling(goal.id, opt.id)}
                                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                                  active
                                    ? opt.id === 'heavy'
                                      ? 'bg-amber-100 text-amber-950'
                                      : 'bg-emerald-700 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {todayCheckIn.reaction === 'heavy' && recentHeavyCount < 2 && (
                        <span className="text-[11px] text-slate-500">
                          Off days happen—keeping your plan steady unless this repeats.
                        </span>
                      )}

                      {todayCheckIn.reaction === 'heavy' && recentHeavyCount >= 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            toggleAdaptPanel(
                              goal.id,
                              'This step has felt heavy a couple times recently—can we make it lighter or change the angle?'
                            )
                          }
                          className="text-xs font-semibold text-amber-900 hover:text-amber-950 underline underline-offset-2 whitespace-nowrap"
                        >
                          Heavy {recentHeavyCount}x this week — lighten it?
                        </button>
                      )}
                    </div>
                  )}

                  {/* Tidy Expandable "More" Utility Strip */}
                  {isMoreOpen && (
                    <div className="canopy-fade-up flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                      {!doneToday && (
                        <button
                          type="button"
                          onClick={() => toggleTimer(goal.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
                        >
                          {isTimerActive && timerRunning ? (
                            <Pause className="h-3.5 w-3.5 text-emerald-700" />
                          ) : isTimerActive ? (
                            <Play className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <Timer className="h-3.5 w-3.5 text-slate-500" />
                          )}
                          <span className="font-mono tabular-nums">
                            {isTimerActive ? formatTimer(timerSecondsLeft) : 'Start 2m timer'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setPlaybookGoalId((prev) => (prev === goal.id ? null : goal.id))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
                      >
                        <Shield className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Backup plans ({goal.obstacles.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadGoalCalendarIcs(goal)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
                      >
                        <CalendarPlus className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Add to Calendar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMoreGoalId(null);
                          onPauseGoal(goal.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
                      >
                        <PauseCircle className="h-3.5 w-3.5 text-amber-700" />
                        <span>Pause for a season</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenPlanForGoal(goal.id)}
                        className="ml-auto text-xs font-medium text-emerald-800 hover:text-emerald-950 whitespace-nowrap"
                      >
                        View full plan →
                      </button>
                    </div>
                  )}

                  {/* Gentle Bounce-Back Strip (when quiet past cadence threshold) */}
                  {missedDays !== null && !doneToday && (
                    <div className="canopy-fade-up bg-amber-50/70 border border-amber-200 rounded-lg px-4 py-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-xs text-amber-950">
                          <Sunrise className="h-4 w-4 text-amber-700 shrink-0" />
                          <span>
                            <span className="font-semibold">Welcome back:</span> It’s been{' '}
                            <span className="font-mono tabular-nums font-semibold">
                              {missedDays}
                            </span>{' '}
                            days—restart gently with zero guilt.
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setTimerRunning(false);
                              setTimerGoalId(null);
                              onCompleteReaction(goal, 'two_min', 'Gentle 2-minute reentry');
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap"
                          >
                            2-Min Restart
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isBounceOpen) {
                                setBounceGoalId(null);
                                setPendingBounceBack(null);
                              } else {
                                setBounceGoalId(goal.id);
                                setBounceInput('');
                                setBounceError(null);
                                setPendingBounceBack(null);
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-100/60 rounded-md whitespace-nowrap"
                          >
                            {isBounceOpen ? 'Close' : 'Gentle Reset'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDismissBounceBack(goal.id)}
                            className="px-2 py-1.5 text-xs font-medium text-amber-800/80 hover:text-amber-950"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>

                      {isBounceOpen && (
                        <div className="pt-2 border-t border-amber-200/80 space-y-3">
                          {goalPendingBounce ? (
                            <PlanChangePreview
                              title="Proposed Gentle Reset"
                              reply={goalPendingBounce.bounceBack.reply}
                              diffs={buildBounceBackDiff(goal, goalPendingBounce.bounceBack)}
                              learnedInsight={goalPendingBounce.bounceBack.learnedInsight}
                              personalMemory={personalMemory}
                              applyLabel="Apply Reset"
                              discardLabel="Edit Note"
                              onApply={handleConfirmBounceBack}
                              onDiscard={() => setPendingBounceBack(null)}
                            />
                          ) : (
                            <form
                              onSubmit={(e) => handlePreviewBounceBack(e, goal, missedDays)}
                              className="space-y-2.5"
                            >
                              {bounceError && (
                                <div className="bg-rose-50 border border-rose-200 rounded-md p-2.5 text-xs text-rose-800">
                                  {bounceError}
                                </div>
                              )}
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  required
                                  autoFocus
                                  value={bounceInput}
                                  onChange={(e) => setBounceInput(e.target.value)}
                                  placeholder="What got in the way? Canopy will lighten your restart..."
                                  className="flex-1 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                                />
                                <button
                                  type="submit"
                                  disabled={loadingBounce || !bounceInput.trim()}
                                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                                >
                                  {loadingBounce ? 'Preparing reset...' : 'Preview Reset'}
                                </button>
                              </div>
                              {loadingBounce && (
                                <ThinkingSteps
                                  compact
                                  phases={[
                                    'Reading what got in the way...',
                                    'Drafting a lighter zero-guilt restart...',
                                  ]}
                                />
                              )}
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Calm Feedback after Plan Adaptation */}
                  {latestReply && (
                    <div className="canopy-fade-up bg-emerald-50/70 border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-950">
                      <span className="font-semibold">Plan updated:</span> {latestReply}
                    </div>
                  )}

                  {!latestReply && latestAdaptation && latestAdaptation.date === todayKey && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Adapted today:</span>{' '}
                      {latestAdaptation.summary}
                    </div>
                  )}

                  {/* Active 2-Min Launch Timer Strip */}
                  {isTimerActive && !doneToday && (
                    <div className="canopy-fade-up bg-emerald-50/70 border border-emerald-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-emerald-950">
                        <span className="font-mono tabular-nums font-semibold mr-2">
                          {formatTimer(timerSecondsLeft)}
                        </span>
                        <span className="font-semibold">
                          {timerSecondsLeft === 0 ? '2 minutes complete — ' : '2-minute step: '}
                        </span>
                        {goal.twoMinuteStep}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTimerRunning(false);
                          setTimerGoalId(null);
                          onCompleteReaction(goal, 'two_min');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap"
                      >
                        Log 2-Min Step
                      </button>
                    </div>
                  )}

                  {/* Open Free-Text Adaptive Composer + Before/After Preview */}
                  {isAdaptOpen && (
                    <div className="canopy-fade-up bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                      {goalPendingAdaptation ? (
                        <PlanChangePreview
                          title="Proposed Plan Update"
                          reply={goalPendingAdaptation.adaptation.reply}
                          diffs={buildAdaptationDiff(goal, goalPendingAdaptation.adaptation)}
                          learnedInsight={goalPendingAdaptation.adaptation.learnedInsight}
                          personalMemory={personalMemory}
                          applyLabel="Apply Update"
                          discardLabel="Edit Message"
                          onApply={handleConfirmAdaptation}
                          onDiscard={() => setPendingAdaptation(null)}
                        />
                      ) : (
                        <form
                          onSubmit={(e) => handlePreviewAdaptation(e, goal, activeStep.title)}
                          className="space-y-3"
                        >
                          <div className="space-y-0.5">
                            <div className="text-xs font-semibold text-slate-900">
                              Tell Canopy how it went or what needs to shift
                            </div>
                            <p className="text-xs text-slate-500">
                              Write anything—if it’s just an off day Canopy won’t overreact, and you’ll always preview changes before applying.
                            </p>
                          </div>

                          {adaptError && (
                            <div className="bg-rose-50 border border-rose-200 rounded-md p-2.5 text-xs text-rose-800">
                              {adaptError}
                            </div>
                          )}

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              required
                              autoFocus
                              value={adaptFeedback}
                              onChange={(e) => setAdaptFeedback(e.target.value)}
                              placeholder="Write freely..."
                              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                            />
                            <button
                              type="submit"
                              disabled={adapting || !adaptFeedback.trim()}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                            >
                              <Sprout className="h-3.5 w-3.5" />
                              <span>{adapting ? 'Preparing preview...' : 'Preview Update'}</span>
                            </button>
                          </div>
                          {adapting && (
                            <ThinkingSteps
                              compact
                              phases={[
                                'Weighing what you shared...',
                                'Checking if this is temporary or a shift...',
                                'Building a before/after preview...',
                              ]}
                            />
                          )}
                        </form>
                      )}
                    </div>
                  )}

                  {/* Backup Plans Quick Peek (managed in Plan & Progress) */}
                  {isPlaybookOpen && (
                    <div className="canopy-fade-up bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-xs font-semibold text-slate-900">
                          Backup Plans for Tough Moments
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenPlanForGoal(goal.id)}
                            className="text-xs font-medium text-emerald-800 hover:text-emerald-950"
                          >
                            Manage in Plan →
                          </button>
                          <button
                            type="button"
                            onClick={() => setPlaybookGoalId(null)}
                            className="text-xs text-slate-500 hover:text-slate-800"
                          >
                            Close
                          </button>
                        </div>
                      </div>

                      {goal.obstacles.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No backup plans yet—add one anytime from Plan &amp; Progress.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200/70 bg-white border border-slate-200 rounded-lg">
                          {goal.obstacles.map((ob) => (
                            <div key={ob.id} className="p-3 text-xs space-y-0.5">
                              <div className="text-slate-700">
                                <span className="font-semibold text-slate-900">If:</span> {ob.trigger}
                              </div>
                              <div className="text-emerald-900">
                                <span className="font-semibold">Then:</span> {ob.fallback}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Occasional Evolving Checklist Prompt */}
                  {showDiscoveryPrompt && !isDiscoveryOpen && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs text-slate-700">
                        <Compass className="h-4 w-4 text-emerald-700 shrink-0" />
                        <span>
                          <span className="font-semibold text-slate-900">Quick check-in:</span>{' '}
                          You’ve logged a few sessions—want a 2-step check-in to grow your next path?
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onDismissDiscovery(goal.id)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
                        >
                          Later
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartDiscovery(goal)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                        >
                          Start Check-In
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Active Occasional 2-Step Evolving Checklist Flow */}
                  {isDiscoveryOpen && (
                    <div className="canopy-fade-up bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-semibold text-slate-900">
                          {discoveryBranches.length > 0
                            ? 'Tailored next paths'
                            : discoveryCurrentStep
                              ? `Checking in on your rhythm · Step ${discoveryCurrentStep.stepNumber} of ${discoveryCurrentStep.totalStepsHint}`
                              : 'Checking in on your rhythm'}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDiscoveryGoalId(null);
                            setDiscoveryBranches([]);
                            setDiscoveryCurrentStep(null);
                            setDiscoveryCompletedSteps([]);
                          }}
                          className="text-xs text-slate-500 hover:text-slate-800"
                        >
                          Close
                        </button>
                      </div>

                      {discoveryError && (
                        <div className="bg-rose-50 border border-rose-200 rounded-md p-2.5 text-xs text-rose-800">
                          {discoveryError}
                        </div>
                      )}

                      {discoveryLoading ? (
                        <ThinkingSteps
                          compact
                          phases={
                            discoveryCompletedSteps.length === 0
                              ? [
                                  'Reviewing your recent sessions...',
                                  'Preparing a tailored check-in checklist...',
                                ]
                              : [
                                  'Weaving in what you selected...',
                                  'Preparing the next step...',
                                ]
                          }
                        />
                      ) : discoveryBranches.length > 0 ? (
                        <div className="space-y-3">
                          <div className="text-xs font-medium text-emerald-900">
                            Pick a new path shaped by your check-in:
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {discoveryBranches.map((sb) => (
                              <div
                                key={sb.branchTitle}
                                className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-3"
                              >
                                <div className="space-y-1.5">
                                  <div className="text-[11px] font-medium text-emerald-700">
                                    {sb.theme}
                                  </div>
                                  <div className="font-display text-sm font-semibold text-slate-900">
                                    {sb.branchTitle}
                                  </div>
                                  <p className="text-xs text-slate-600 leading-relaxed">
                                    {sb.rationale}
                                  </p>
                                  <ul className="space-y-1 pt-2 border-t border-slate-100">
                                    {sb.steps.map((st, idx) => (
                                      <li key={idx} className="text-xs text-slate-700">
                                        <span className="font-mono text-[11px] text-slate-400 mr-1">
                                          0{idx + 1}.
                                        </span>
                                        {st.title}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onApplyDeepenedBranch(goal.id, sb);
                                    setDiscoveryGoalId(null);
                                    setDiscoveryBranches([]);
                                    setDiscoveryCurrentStep(null);
                                    setDiscoveryCompletedSteps([]);
                                  }}
                                  className="w-full py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md"
                                >
                                  Adopt Path
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : discoveryCurrentStep ? (
                        <form
                          onSubmit={(e) => handleAdvanceDiscovery(e, goal)}
                          className="space-y-3"
                        >
                          {discoveryCurrentStep.understanding && (
                            <p className="text-xs text-emerald-900 font-medium">
                              {discoveryCurrentStep.understanding}
                            </p>
                          )}
                          <ChecklistStepFields
                            step={discoveryCurrentStep}
                            selectedIds={discoverySelectedIds}
                            customNote={discoveryCustomNote}
                            disabled={evolvingDiscovery}
                            noteInputId={`discovery-note-${goal.id}`}
                            onToggleOption={toggleDiscoveryOption}
                            onChangeCustomNote={setDiscoveryCustomNote}
                          />

                          {evolvingDiscovery && (
                            <ThinkingSteps
                              compact
                              phases={[
                                'Synthesizing your check-in answers...',
                                'Growing three tailored next paths...',
                              ]}
                            />
                          )}

                          <div className="flex items-center justify-between pt-1">
                            {discoveryCompletedSteps.length > 0 ? (
                              <button
                                type="button"
                                onClick={handleDiscoveryBack}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                <span>Back</span>
                              </button>
                            ) : (
                              <span />
                            )}
                            <button
                              type="submit"
                              disabled={!canAdvanceDiscovery || evolvingDiscovery}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                            >
                              <span>
                                {evolvingDiscovery
                                  ? 'Growing next paths...'
                                  : discoveryCurrentStep.readyToDraft
                                    ? 'See Next Paths'
                                    : 'Next'}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </form>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Paused Goals (Quiet Footer Strip) */}
      {pausedGoals.length > 0 && (
        <section className="space-y-2.5">
          <div className="text-xs font-semibold text-slate-500">
            Paused for a season ({pausedGoals.length})
          </div>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {pausedGoals.map((g) => (
              <div
                key={g.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-slate-800">{g.title}</div>
                  <div className="text-xs text-slate-500">
                    Streak preserved · Ready whenever you want to pick it back up
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPauseGoal(g.id)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                >
                  Resume
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
