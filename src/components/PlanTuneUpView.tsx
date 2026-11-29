import { useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Flame,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Sprout,
  Trash2,
} from 'lucide-react';
import type {
  Branch,
  CadenceType,
  Goal,
  MemoryInsight,
  PlanAdaptationResponse,
  SuggestedBranch,
  WeeklyTuneUpResponse,
} from '../types.ts';
import {
  REACTION_LABELS,
  calculateBestStreak,
  calculateCurrentStreak,
  countCompletedSteps,
  formatCadenceLabel,
  formatDisplayDate,
  getActiveStepForGoal,
  getLast14DaysCadence,
  getWeeklySummaryStats,
  isStreakCountingCheckIn,
  offsetDateKey,
} from '../utils/streaks.ts';
import { buildAdaptationDiff } from '../utils/planDiff.ts';
import { downloadGoalCalendarIcs } from '../utils/calendar.ts';
import {
  requestEvolvingBranches,
  requestPlanAdaptation,
  requestWeeklyTuneUp,
} from '../services/api.ts';
import { BranchTreeCanvas } from './BranchTreeCanvas.tsx';
import { PlanChangePreview } from './PlanChangePreview.tsx';
import { RhythmReflectionCard } from './RhythmReflectionCard.tsx';
import { ThinkingSteps } from './ThinkingSteps.tsx';

interface PlanTuneUpViewProps {
  goals: Goal[];
  personalMemory: MemoryInsight[];
  behavioralBrief: string;
  selectedGoalId: string | null;
  onSelectGoal: (id: string) => void;
  onOpenReviseGoal: (goal: Goal) => void;
  onDeleteGoal: (goalId: string) => void;
  onTogglePauseGoal: (goalId: string) => void;
  onToggleCompleteGoal: (goalId: string) => void;
  onChangeGoalCadence: (goalId: string, cadence: CadenceType) => void;
  onToggleBranchStep: (goalId: string, branchId: string, stepId: string) => void;
  onAdoptSuggestedBranch: (goalId: string, suggested: SuggestedBranch) => void;
  onAddObstacle: (goalId: string, payload: { trigger: string; fallback: string }) => void;
  onApplyAdaptation: (params: {
    goalId: string;
    feedbackText: string;
    adaptation: PlanAdaptationResponse;
  }) => void;
  onDeleteObstacle: (goalId: string, obstacleId: string) => void;
  onOpenNewGoal: () => void;
}

type GoalDetailTab = 'path' | 'rhythm' | 'history';

export function PlanTuneUpView({
  goals,
  personalMemory,
  behavioralBrief,
  selectedGoalId,
  onSelectGoal,
  onOpenReviseGoal,
  onDeleteGoal,
  onTogglePauseGoal,
  onToggleCompleteGoal,
  onChangeGoalCadence,
  onToggleBranchStep,
  onAdoptSuggestedBranch,
  onAddObstacle,
  onApplyAdaptation,
  onDeleteObstacle,
  onOpenNewGoal,
}: PlanTuneUpViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'paused' | 'completed' | 'all'>('active');
  const [detailTab, setDetailTab] = useState<GoalDetailTab>('path');
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);

  // Weekly Tune-Up state
  const [tuningUp, setTuningUp] = useState(false);
  const [tuneUpError, setTuneUpError] = useState<string | null>(null);
  const [tuneUp, setTuneUp] = useState<WeeklyTuneUpResponse | null>(null);
  const [tuneUpApplied, setTuneUpApplied] = useState(false);

  // AI Branch Evolution state
  const [branchDirection, setBranchDirection] = useState('');
  const [isEvolving, setIsEvolving] = useState(false);
  const [evolveError, setEvolveError] = useState<string | null>(null);
  const [suggestedBranches, setSuggestedBranches] = useState<SuggestedBranch[]>([]);

  // AI Backup Plan prompt + Before/After preview
  const [obstacleInput, setObstacleInput] = useState('');
  const [solvingObstacle, setSolvingObstacle] = useState(false);
  const [obstacleError, setObstacleError] = useState<string | null>(null);
  const [pendingObstacle, setPendingObstacle] = useState<{
    goalId: string;
    feedbackText: string;
    adaptation: PlanAdaptationResponse;
  } | null>(null);
  const [obstacleReply, setObstacleReply] = useState<string | null>(null);

  const weeklyStats = getWeeklySummaryStats(goals);

  const filteredGoals = goals.filter((g) => {
    const matchesStatus = statusFilter === 'all' ? true : g.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      g.title.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const activeGoal =
    filteredGoals.find((g) => g.id === selectedGoalId) ??
    filteredGoals[0] ??
    goals.find((g) => g.id === selectedGoalId) ??
    goals[0] ??
    null;

  async function handleRunTuneUp() {
    setTuningUp(true);
    setTuneUpError(null);
    setTuneUpApplied(false);
    try {
      const startKey = offsetDateKey(-6);
      const goalsSnapshot = goals
        .filter((g) => g.status === 'active')
        .map((g) => {
          const recent = g.checkIns.filter((c) => c.date >= startKey);
          return {
            id: g.id,
            title: g.title,
            cadence: g.cadence,
            currentStreak: calculateCurrentStreak(g.checkIns, g.cadence, undefined, g.pausedAt),
            recentCheckIns: recent.filter(isStreakCountingCheckIn).length,
            recentTwoMinCount: recent.filter((c) => c.reaction === 'two_min').length,
            recentReactions: recent.map((c) => c.reaction),
            recentNotes: recent.map((c) => c.note).filter(Boolean) as string[],
            obstacleCount: g.obstacles.length,
            branchCount: g.branches.length,
          };
        });

      const res = await requestWeeklyTuneUp({
        weeklyStats,
        goalsSnapshot,
        personalMemory,
        behavioralBrief,
      });
      setTuneUp(res);
    } catch (err) {
      setTuneUpError(err instanceof Error ? err.message : 'Unable to run Weekly Tune-Up.');
    } finally {
      setTuningUp(false);
    }
  }

  async function handleApplyTuneUp() {
    if (!tuneUp) return;
    const target =
      goals.find((g) => g.id === tuneUp.targetGoalId) ??
      goals.find((g) => g.title === tuneUp.targetGoalTitle) ??
      goals.find((g) => g.status === 'active');

    if (tuneUp.actionType === 'lower_cadence' && target && tuneUp.newCadence) {
      onChangeGoalCadence(target.id, tuneUp.newCadence);
      setTuneUpApplied(true);
    } else if (tuneUp.actionType === 'add_obstacle' && target && tuneUp.suggestedObstacle) {
      onAddObstacle(target.id, tuneUp.suggestedObstacle);
      onSelectGoal(target.id);
      setDetailTab('rhythm');
      setTuneUpApplied(true);
    } else if (tuneUp.actionType === 'evolve_branch' && target) {
      onSelectGoal(target.id);
      setDetailTab('path');
      setTuneUpApplied(true);
      await handleEvolveBranchesForGoal(target);
    } else {
      setTuneUpApplied(true);
    }
  }

  async function handleEvolveBranchesForGoal(goalToEvolve: Goal, customDirection?: string) {
    setIsEvolving(true);
    setEvolveError(null);
    try {
      const currentStreak = calculateCurrentStreak(
        goalToEvolve.checkIns,
        goalToEvolve.cadence,
        undefined,
        goalToEvolve.pausedAt
      );
      const bestStreak = calculateBestStreak(goalToEvolve.checkIns, goalToEvolve.cadence);
      const suggestions = await requestEvolvingBranches({
        goal: goalToEvolve,
        currentStreak,
        bestStreak,
        directionText: customDirection?.trim() || undefined,
        personalMemory,
        behavioralBrief,
      });
      setSuggestedBranches(suggestions);
      if (customDirection) {
        setBranchDirection('');
      }
    } catch (err) {
      setEvolveError(err instanceof Error ? err.message : 'Unable to suggest paths right now.');
    } finally {
      setIsEvolving(false);
    }
  }

  function handleAdopt(suggested: SuggestedBranch) {
    if (!activeGoal) return;
    onAdoptSuggestedBranch(activeGoal.id, suggested);
    setSuggestedBranches((prev) => prev.filter((b) => b.branchTitle !== suggested.branchTitle));
  }

  async function handlePreviewObstacle(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGoal || !obstacleInput.trim()) return;
    setSolvingObstacle(true);
    setObstacleError(null);
    setObstacleReply(null);

    try {
      const trimmed = obstacleInput.trim();
      const activeStep = getActiveStepForGoal(activeGoal);
      const adaptation = await requestPlanAdaptation({
        goal: activeGoal,
        currentStepTitle: activeStep.title,
        feedbackText: trimmed,
        contextHint: 'obstacle_playbook',
        personalMemory,
        behavioralBrief,
      });
      setPendingObstacle({
        goalId: activeGoal.id,
        feedbackText: trimmed,
        adaptation,
      });
    } catch (err) {
      setObstacleError(err instanceof Error ? err.message : 'Unable to build a backup right now.');
    } finally {
      setSolvingObstacle(false);
    }
  }

  function handleConfirmObstacle() {
    if (!pendingObstacle) return;
    onApplyAdaptation(pendingObstacle);
    setObstacleReply(pendingObstacle.adaptation.reply);
    setPendingObstacle(null);
    setObstacleInput('');
  }

  if (goals.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900">
          Your Plan & Progress space is ready
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Write anything you want to work toward—Canopy will guide you through a short evolving checklist and build a living plan that grows with you.
        </p>
        <button
          type="button"
          onClick={onOpenNewGoal}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
        >
          <Plus className="h-4 w-4" />
          <span>New Goal</span>
        </button>
      </div>
    );
  }

  const streak = activeGoal
    ? calculateCurrentStreak(activeGoal.checkIns, activeGoal.cadence, undefined, activeGoal.pausedAt)
    : 0;
  const bestStreak = activeGoal ? calculateBestStreak(activeGoal.checkIns, activeGoal.cadence) : 0;
  const cadence14 = activeGoal ? getLast14DaysCadence(activeGoal.checkIns) : [];
  const activePendingObstacle =
    activeGoal && pendingObstacle && pendingObstacle.goalId === activeGoal.id
      ? pendingObstacle
      : null;

  return (
    <div className="space-y-6">
      {/* Unified Rhythm Reflection & Weekly Tune-Up */}
      <RhythmReflectionCard
        goals={goals}
        headerAction={
          <button
            type="button"
            disabled={tuningUp || weeklyStats.activeCount === 0}
            onClick={handleRunTuneUp}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>{tuningUp ? 'Reviewing week...' : 'Weekly Tune-Up'}</span>
          </button>
        }
        tuneUpSlot={
          (tuningUp || tuneUpError || tuneUp) && (
            <div className="space-y-3">
              {tuningUp && (
                <ThinkingSteps
                  compact
                  phases={[
                    'Reviewing your last 7 days...',
                    'Spotting where energy flowed or felt heavy...',
                    'Picking one grounded adjustment...',
                  ]}
                />
              )}

              {tuneUpError && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-800">
                  {tuneUpError}
                </div>
              )}

              {tuneUp && (
                <div className="canopy-fade-up bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-900">{tuneUp.summary}</div>
                    <p className="text-xs text-slate-600">{tuneUp.observation}</p>
                    <p className="text-xs text-emerald-900 font-medium pt-0.5">
                      {tuneUp.actionRationale}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={tuneUpApplied}
                    onClick={handleApplyTuneUp}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                      tuneUpApplied
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-emerald-700 text-white hover:bg-emerald-800'
                    }`}
                  >
                    {tuneUpApplied ? 'Applied' : tuneUp.actionLabel}
                  </button>
                </div>
              )}
            </div>
          )
        }
      />

      {/* Split Goal Zoom-Out Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search goals..."
                aria-label="Search goals"
                className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
              {(['active', 'paused', 'completed', 'all'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                    statusFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {filteredGoals.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No goals in this view.
              </div>
            ) : (
              filteredGoals.map((goal) => {
                const isSelected = activeGoal?.id === goal.id;
                const gStreak = calculateCurrentStreak(
                  goal.checkIns,
                  goal.cadence,
                  undefined,
                  goal.pausedAt
                );
                const steps = countCompletedSteps(goal);
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={() => {
                      onSelectGoal(goal.id);
                      setSuggestedBranches([]);
                      setEvolveError(null);
                      setSelectedBranchId(null);
                      setConfirmDeleteGoalId(null);
                      setObstacleReply(null);
                      setObstacleError(null);
                      setPendingObstacle(null);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">
                        {goal.category} · {formatCadenceLabel(goal.cadence)}
                        {goal.status === 'paused' ? ' · Paused' : ''}
                      </span>
                      <span className="font-mono tabular-nums font-medium text-slate-700 shrink-0">
                        {gStreak}d
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                      {goal.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                      <span>{goal.branches.length} paths</span>
                      <span className="font-mono tabular-nums">
                        {steps.done}/{steps.total} steps
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {activeGoal && (
          <div className="xl:col-span-8 space-y-6">
            {/* Goal Summary Header + Clean Detail Tabs */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{activeGoal.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatCadenceLabel(activeGoal.cadence)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Started {formatDisplayDate(activeGoal.createdAt)}</span>
                    {activeGoal.status === 'paused' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700">Paused Season</span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                    {activeGoal.title}
                  </h2>
                  {activeGoal.purpose && (
                    <p className="text-sm text-slate-600 leading-relaxed">{activeGoal.purpose}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenReviseGoal(activeGoal)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Adjust Plan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadGoalCalendarIcs(activeGoal)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                  >
                    <CalendarPlus className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Calendar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePauseGoal(activeGoal.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      activeGoal.status === 'paused'
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {activeGoal.status === 'paused' ? (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" />
                        <span>Resume</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="h-3.5 w-3.5" />
                        <span>Pause</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleCompleteGoal(activeGoal.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    <span>{activeGoal.status === 'completed' ? 'Reopen' : 'Achieved'}</span>
                  </button>

                  {confirmDeleteGoalId === activeGoal.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteGoalId(null);
                          onDeleteGoal(activeGoal.id);
                        }}
                        className="px-3 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg whitespace-nowrap"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGoalId(null)}
                        className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteGoalId(activeGoal.id)}
                      aria-label="Delete goal"
                      title="Delete goal"
                      className="p-2 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 hover:border-rose-200 rounded-lg"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <div className="text-[11px] text-slate-500">Current Streak</div>
                    <div className="flex items-center gap-1.5 mt-0.5 font-mono tabular-nums text-base font-semibold text-slate-900">
                      <Flame className={`h-4 w-4 ${streak > 0 ? 'text-amber-600' : 'text-slate-300'}`} />
                      <span>{streak}d</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Best Streak</div>
                    <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-slate-900">
                      {bestStreak}d
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Sessions Logged</div>
                    <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-slate-900">
                      {activeGoal.checkIns.filter(isStreakCountingCheckIn).length}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 mb-1">14-Day Rhythm</div>
                    <div className="flex items-center gap-1">
                      {cadence14.map((c) => (
                        <div
                          key={c.date}
                          title={`${c.label}: ${c.completed ? 'Done' : 'Open'}`}
                          className={`h-3 w-3 rounded-[3px] ${
                            c.completed
                              ? 'bg-emerald-600'
                              : c.isToday
                                ? 'border border-emerald-600 bg-white'
                                : 'bg-slate-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Focused 3-Tab Switcher to prevent vertical clutter */}
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'path', label: 'Path & Steps' },
                      { id: 'rhythm', label: 'Rhythm & Backups' },
                      { id: 'history', label: 'History' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDetailTab(tab.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        detailTab === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* TAB 1: PATH & STEPS */}
            {detailTab === 'path' && (
              <div className="canopy-fade-up space-y-6">
                <BranchTreeCanvas
                  goal={activeGoal}
                  onToggleStep={(branchId, stepId) =>
                    onToggleBranchStep(activeGoal.id, branchId, stepId)
                  }
                  selectedBranchId={selectedBranchId}
                  onSelectBranch={(bId) =>
                    setSelectedBranchId((prev) => (prev === bId ? null : bId))
                  }
                  onEvolveBranches={() => handleEvolveBranchesForGoal(activeGoal)}
                  isEvolving={isEvolving}
                />

                {/* Free-Text Direction for Growing New Paths */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!branchDirection.trim()) return;
                    handleEvolveBranchesForGoal(activeGoal, branchDirection);
                  }}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-2.5"
                >
                  <input
                    type="text"
                    value={branchDirection}
                    onChange={(e) => setBranchDirection(e.target.value)}
                    placeholder="Tell Canopy where you want this goal to grow next..."
                    className="flex-1 rounded-lg border border-slate-200 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isEvolving || !branchDirection.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                  >
                    <Sprout className="h-3.5 w-3.5" />
                    <span>{isEvolving ? 'Growing...' : 'Grow This Direction'}</span>
                  </button>
                </form>

                {isEvolving && (
                  <ThinkingSteps
                    compact
                    phases={[
                      'Reading your progress so far...',
                      'Balancing familiar rhythm with a fresh angle...',
                      'Drafting next paths...',
                    ]}
                  />
                )}

                {evolveError && (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800">
                    {evolveError}
                  </div>
                )}

                {suggestedBranches.length > 0 && (
                  <section className="canopy-fade-up bg-emerald-50/50 border border-emerald-200 rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                        <Sprout className="h-4 w-4" />
                        <span>Next Paths — Familiar & Fresh Angles</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSuggestedBranches([])}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800"
                      >
                        Dismiss
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {suggestedBranches.map((sb) => (
                        <div
                          key={sb.branchTitle}
                          className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-2">
                            <div className="text-[11px] font-medium text-emerald-700">
                              {sb.theme}
                            </div>
                            <h4 className="font-display text-sm font-semibold text-slate-900">
                              {sb.branchTitle}
                            </h4>
                            <p className="text-xs text-slate-600 leading-relaxed">{sb.rationale}</p>
                            <ul className="space-y-1.5 pt-2 border-t border-slate-100">
                              {sb.steps.map((step, i) => (
                                <li key={i} className="text-xs text-slate-700 leading-snug">
                                  <span className="font-mono text-[11px] text-slate-400 mr-1.5">
                                    0{i + 1}.
                                  </span>
                                  {step.title}
                                </li>
                              ))}
                            </ul>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAdopt(sb)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Adopt Path</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {activeGoal.branches.length > 0 && (
                  <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        Steps in Your Plan
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        The next open step automatically appears on Today. Use Adjust Plan anytime to reshape them.
                      </p>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {activeGoal.branches.map((branch: Branch) => {
                        const done = branch.steps.filter((s) => s.completed).length;
                        return (
                          <div key={branch.id} className="px-6 py-5 space-y-3">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div>
                                <div className="text-xs text-slate-500">{branch.theme}</div>
                                <h4 className="font-display text-sm font-semibold text-slate-900">
                                  {branch.title}
                                </h4>
                              </div>
                              <span className="font-mono tabular-nums text-xs text-slate-500">
                                {done} / {branch.steps.length}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">{branch.rationale}</p>

                            <div className="space-y-2">
                              {branch.steps.map((step) => (
                                <div key={step.id} className="flex items-start gap-3 py-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onToggleBranchStep(activeGoal.id, branch.id, step.id)
                                    }
                                    aria-label={`Toggle step ${step.title}`}
                                    className="mt-0.5 shrink-0"
                                  >
                                    {step.completed ? (
                                      <span className="h-4 w-4 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                                      </span>
                                    ) : (
                                      <Circle className="h-4 w-4 text-slate-300" />
                                    )}
                                  </button>
                                  <div className="min-w-0 flex-1">
                                    <div
                                      className={`text-xs font-medium ${
                                        step.completed ? 'line-through text-slate-400' : 'text-slate-900'
                                      }`}
                                    >
                                      {step.title}
                                    </div>
                                    <p className="text-xs text-slate-500 mt-0.5">{step.detail}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* TAB 2: RHYTHM & BACKUPS */}
            {detailTab === 'rhythm' && (
              <section className="canopy-fade-up bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500">When & Where</div>
                    <div className="text-xs font-semibold text-slate-900">
                      {activeGoal.implementationIntention.cue}
                    </div>
                    <div className="text-xs text-slate-600">
                      {activeGoal.implementationIntention.when} · {activeGoal.implementationIntention.where}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500">2-Minute Version</div>
                    <div className="text-xs font-semibold text-slate-900">
                      {activeGoal.twoMinuteStep}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  <div className="text-xs font-semibold text-slate-800">Backup Plans</div>

                  {activeGoal.obstacles.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No backup plans yet—describe any recurring hurdle below and Canopy will craft one for you.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {activeGoal.obstacles.map((ob) => (
                        <div key={ob.id} className="p-3.5 flex items-center justify-between gap-3">
                          <div className="text-xs space-y-0.5">
                            <div className="text-slate-800">
                              <span className="font-semibold">If:</span> {ob.trigger}
                            </div>
                            <div className="text-emerald-900">
                              <span className="font-semibold">Then:</span> {ob.fallback}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteObstacle(activeGoal.id, ob.id)}
                            aria-label="Delete rule"
                            className="p-1 text-slate-300 hover:text-rose-600 shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {obstacleError && (
                    <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5 text-xs text-rose-800">
                      {obstacleError}
                    </div>
                  )}

                  {obstacleReply && !activePendingObstacle && (
                    <div className="canopy-fade-up bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-950">
                      {obstacleReply}
                    </div>
                  )}

                  {activePendingObstacle ? (
                    <PlanChangePreview
                      title="Proposed Backup Plan"
                      reply={activePendingObstacle.adaptation.reply}
                      diffs={buildAdaptationDiff(activeGoal, activePendingObstacle.adaptation)}
                      learnedInsight={activePendingObstacle.adaptation.learnedInsight}
                      personalMemory={personalMemory}
                      applyLabel="Add Backup"
                      discardLabel="Edit"
                      onApply={handleConfirmObstacle}
                      onDiscard={() => setPendingObstacle(null)}
                    />
                  ) : (
                    <form onSubmit={handlePreviewObstacle} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={obstacleInput}
                        onChange={(e) => setObstacleInput(e.target.value)}
                        placeholder="Share an obstacle you keep running into..."
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={solvingObstacle || !obstacleInput.trim()}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                      >
                        {solvingObstacle ? 'Crafting backup...' : 'Preview Backup'}
                      </button>
                    </form>
                  )}
                </div>
              </section>
            )}

            {/* TAB 3: HISTORY & EVOLUTION */}
            {detailTab === 'history' && (
              <div className="canopy-fade-up space-y-6">
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="text-xs font-semibold text-slate-800">Recent Sessions</div>
                  {activeGoal.checkIns.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No sessions logged yet—your daily feelings and timing rhythm will appear here.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {activeGoal.checkIns
                        .slice(-12)
                        .reverse()
                        .map((ci) => (
                          <div key={ci.id} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
                            <div className="space-y-0.5 min-w-0">
                              <div className="font-medium text-slate-900">
                                {REACTION_LABELS[ci.reaction]}
                                {ci.timeOfDay ? (
                                  <span className="font-normal text-slate-500"> · {ci.timeOfDay}</span>
                                ) : null}
                              </div>
                              {ci.stepTitle && (
                                <div className="text-slate-600 truncate">{ci.stepTitle}</div>
                              )}
                              {ci.note && <p className="text-slate-500">“{ci.note}”</p>}
                            </div>
                            <span className="text-[11px] text-slate-400 shrink-0 font-mono tabular-nums">
                              {formatDisplayDate(ci.date)}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </section>

                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="text-xs font-semibold text-slate-800">How This Plan Evolved</div>
                  {activeGoal.adaptations.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Whenever you adjust this plan or run a gentle reset, Canopy records the change here.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {activeGoal.adaptations
                        .slice()
                        .reverse()
                        .map((ad) => (
                          <div key={ad.id} className="p-3.5 space-y-0.5 text-xs">
                            <div className="flex items-center justify-between gap-2 text-slate-500">
                              <span className="font-medium text-slate-700">{ad.trigger}</span>
                              <span>{formatDisplayDate(ad.date)}</span>
                            </div>
                            <p className="text-slate-600">{ad.summary}</p>
                          </div>
                        ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
