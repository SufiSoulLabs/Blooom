import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarPlus, Check, Compass, Zap, X } from 'lucide-react';
import type {
  CadenceType,
  DayZeroBlueprint,
  Goal,
  ImplementationIntention,
  IntakeChecklistStep,
  IntakeHistoryEntry,
  LearnedInsightDraft,
  MemoryInsight,
} from '../types.ts';
import { requestGoalBlueprint, requestIntakeChecklistStep } from '../services/api.ts';
import { downloadGoalCalendarIcs } from '../utils/calendar.ts';
import { formatCadenceLabel } from '../utils/streaks.ts';
import { ChecklistStepFields } from './ChecklistStepFields.tsx';
import { ThinkingSteps } from './ThinkingSteps.tsx';

export interface GoalSavePayload {
  title: string;
  purpose: string;
  category: string;
  cadence: CadenceType;
  rootPractice: string;
  twoMinuteStep: string;
  implementationIntention: ImplementationIntention;
  starterBranch?: {
    branchTitle: string;
    theme: string;
    rationale: string;
    steps: Array<{ title: string; detail: string }>;
  };
  learnedInsight?: LearnedInsightDraft;
}

interface GoalModalProps {
  initialWish?: string;
  initialInstantDraft?: boolean;
  personalMemory: MemoryInsight[];
  behavioralBrief: string;
  onClose: () => void;
  onSave: (data: GoalSavePayload) => Goal;
  onLogFirstWin?: (goal: Goal) => void;
}

const CHECKLIST_PHASES = [
  'Reading what you wrote...',
  'Tailoring a short checklist to your goal...',
  'Keeping room for fresh angles...',
];

const DRAFT_PHASES = [
  'Shaping your starting rhythm...',
  'Adding a 2-minute floor for busy days...',
  'Building your first path...',
];

interface CompletedStepSnapshot {
  step: IntakeChecklistStep;
  selectedIds: string[];
  customNote: string;
  historyEntry: IntakeHistoryEntry;
}

export function GoalModal({
  initialWish,
  initialInstantDraft = false,
  personalMemory,
  behavioralBrief,
  onClose,
  onSave,
  onLogFirstWin,
}: GoalModalProps) {
  const [stage, setStage] = useState<'wish' | 'checklist' | 'ready'>('wish');

  // Stage 1: Pure unscripted free-text wish
  const [goalWish, setGoalWish] = useState(initialWish ?? '');
  const [loadingStep, setLoadingStep] = useState(false);

  // Stage 2: Sequential evolving checklists
  const [completedSteps, setCompletedSteps] = useState<CompletedStepSnapshot[]>([]);
  const [currentStep, setCurrentStep] = useState<IntakeChecklistStep | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customNote, setCustomNote] = useState('');
  const [draftingPlan, setDraftingPlan] = useState(false);

  const [flowError, setFlowError] = useState<string | null>(null);
  const [createdGoal, setCreatedGoal] = useState<Goal | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const seeded = initialWish?.trim();
    if (!seeded) return;
    let cancelled = false;

    if (initialInstantDraft) {
      setDraftingPlan(true);
      setFlowError(null);
      requestGoalBlueprint({
        goalWish: seeded,
        history: [],
        personalMemory,
        behavioralBrief,
      })
        .then((bp) => {
          if (cancelled) return;
          const saved = onSave({
            title: bp.title || seeded,
            purpose: bp.purpose || '',
            category: bp.category || 'Personal Growth',
            cadence: bp.cadence || 'daily',
            rootPractice: bp.rootPractice || seeded,
            twoMinuteStep:
              bp.twoMinuteStep || `Spend 2 quiet minutes starting "${seeded}"`,
            implementationIntention: bp.implementationIntention ?? {
              when: '08:00 AM',
              where: 'Dedicated space',
              cue: 'After an ordinary daily anchor',
            },
            starterBranch: bp.starterBranch,
            learnedInsight: bp.learnedInsight,
          });
          setCreatedGoal(saved);
          setStage('ready');
        })
        .catch((err) => {
          if (cancelled) return;
          setFlowError(err instanceof Error ? err.message : 'Unable to draft your plan.');
        })
        .finally(() => {
          if (!cancelled) setDraftingPlan(false);
        });

      return () => {
        cancelled = true;
      };
    }

    setLoadingStep(true);
    setFlowError(null);
    requestIntakeChecklistStep({
      goalWish: seeded,
      history: [],
      personalMemory,
      behavioralBrief,
    })
      .then((step) => {
        if (cancelled) return;
        if (!step || !Array.isArray(step.items) || step.items.length === 0) {
          throw new Error('Could not prepare your first checklist right now. Please try again.');
        }
        setCompletedSteps([]);
        setCurrentStep(step);
        setSelectedIds([]);
        setCustomNote('');
        setStage('checklist');
      })
      .catch((err) => {
        if (cancelled) return;
        setFlowError(err instanceof Error ? err.message : 'Unable to start your checklist.');
      })
      .finally(() => {
        if (!cancelled) setLoadingStep(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWish, initialInstantDraft]);

  async function handleStartChecklist(e: React.FormEvent) {
    e.preventDefault();
    if (!goalWish.trim()) return;
    setLoadingStep(true);
    setFlowError(null);

    try {
      const step = await requestIntakeChecklistStep({
        goalWish: goalWish.trim(),
        history: [],
        personalMemory,
        behavioralBrief,
      });
      if (!step || !Array.isArray(step.items) || step.items.length === 0) {
        throw new Error('Could not prepare your first checklist right now. Please try again.');
      }
      setCompletedSteps([]);
      setCurrentStep(step);
      setSelectedIds([]);
      setCustomNote('');
      setStage('checklist');
    } catch (err) {
      setFlowError(err instanceof Error ? err.message : 'Unable to start your checklist.');
    } finally {
      setLoadingStep(false);
    }
  }

  function toggleOption(optionId: string) {
    if (!currentStep) return;
    if (currentStep.selectionMode === 'single') {
      setSelectedIds((prev) => (prev.includes(optionId) ? [] : [optionId]));
    } else {
      setSelectedIds((prev) =>
        prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId]
      );
    }
  }

  function buildCurrentHistoryEntry(): IntakeHistoryEntry | null {
    if (!currentStep) return null;
    const selectedLabels = currentStep.items
      .filter((item) => selectedIds.includes(item.id))
      .map((item) => item.label);
    const trimmedNote = customNote.trim();
    if (selectedLabels.length === 0 && !trimmedNote) return null;
    return {
      question: currentStep.question,
      selectedItems: selectedLabels,
      ...(trimmedNote ? { customNote: trimmedNote } : {}),
    };
  }

  async function draftPlanWithHistory(finalHistory: IntakeHistoryEntry[]) {
    setDraftingPlan(true);
    setFlowError(null);

    try {
      const bp: DayZeroBlueprint = await requestGoalBlueprint({
        goalWish: goalWish.trim(),
        history: finalHistory,
        personalMemory,
        behavioralBrief,
      });

      const saved = onSave({
        title: bp.title || goalWish.trim(),
        purpose: bp.purpose || '',
        category: bp.category || 'Personal Growth',
        cadence: bp.cadence || 'daily',
        rootPractice: bp.rootPractice || goalWish.trim(),
        twoMinuteStep:
          bp.twoMinuteStep || `Spend 2 quiet minutes starting "${goalWish.trim()}"`,
        implementationIntention: bp.implementationIntention ?? {
          when: '08:00 AM',
          where: 'Dedicated space',
          cue: 'After an ordinary daily anchor',
        },
        starterBranch: bp.starterBranch,
        learnedInsight: bp.learnedInsight,
      });

      setCreatedGoal(saved);
      setStage('ready');
    } catch (err) {
      setFlowError(err instanceof Error ? err.message : 'Unable to draft your plan.');
    } finally {
      setDraftingPlan(false);
    }
  }

  async function handleContinueChecklist(e: React.FormEvent) {
    e.preventDefault();
    if (!currentStep) return;
    const entry = buildCurrentHistoryEntry();
    if (!entry) return;

    const updatedHistory = [...completedSteps.map((s) => s.historyEntry), entry];

    if (currentStep.readyToDraft) {
      await draftPlanWithHistory(updatedHistory);
      return;
    }

    setLoadingStep(true);
    setFlowError(null);
    try {
      const nextStep = await requestIntakeChecklistStep({
        goalWish: goalWish.trim(),
        history: updatedHistory,
        personalMemory,
        behavioralBrief,
      });
      if (!nextStep || !Array.isArray(nextStep.items) || nextStep.items.length === 0) {
        await draftPlanWithHistory(updatedHistory);
        return;
      }

      setCompletedSteps((prev) => [
        ...prev,
        {
          step: currentStep,
          selectedIds,
          customNote,
          historyEntry: entry,
        },
      ]);
      setCurrentStep(nextStep);
      setSelectedIds([]);
      setCustomNote('');
    } catch (err) {
      setFlowError(err instanceof Error ? err.message : 'Unable to load the next checklist step.');
    } finally {
      setLoadingStep(false);
    }
  }

  async function handleDraftEarly() {
    const priorHistory = completedSteps.map((s) => s.historyEntry);
    const currentEntry = buildCurrentHistoryEntry();
    const combined = currentEntry ? [...priorHistory, currentEntry] : priorHistory;
    if (combined.length === 0) return;
    await draftPlanWithHistory(combined);
  }

  function handleBack() {
    setFlowError(null);
    if (completedSteps.length === 0) {
      setStage('wish');
      return;
    }
    const previous = completedSteps[completedSteps.length - 1];
    setCompletedSteps((prev) => prev.slice(0, -1));
    setCurrentStep(previous.step);
    setSelectedIds(previous.selectedIds);
    setCustomNote(previous.customNote);
  }

  const canAdvanceCurrentStep = selectedIds.length > 0 || customNote.trim().length > 0;
  const totalSteps = currentStep?.totalStepsHint ?? 2;
  const activeStepNumber = currentStep?.stepNumber ?? 1;
  const progressPercent = Math.min(100, Math.round((activeStepNumber / totalSteps) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loadingStep && !draftingPlan) {
          onClose();
        }
      }}
    >
      <div className="canopy-fade-up w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div>
            <h2 id="goal-modal-title" className="font-display text-lg font-semibold text-slate-900">
              {stage === 'ready'
                ? 'Your Starting Plan'
                : stage === 'checklist'
                  ? `Understanding Your Goal · Step ${activeStepNumber} of ${totalSteps}`
                  : 'What Do You Want?'}
            </h2>
            {stage === 'wish' && (
              <p className="text-xs text-slate-500 mt-0.5">
                Write anything in your own words. Canopy will adapt a short checklist around it.
              </p>
            )}
            {stage === 'checklist' && (
              <p className="text-xs text-slate-500 mt-0.5">
                Each step evolves from your picks—and always leaves room to surprise yourself.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {stage === 'checklist' && (
          <div className="h-1 w-full bg-slate-100 shrink-0">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}

        <div className="overflow-y-auto p-6">
          {stage === 'wish' && (
            <form onSubmit={handleStartChecklist} className="space-y-5">
              {flowError && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-3.5 text-xs text-rose-800">
                  {flowError}
                </div>
              )}

              <div>
                <label htmlFor="goal-wish" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Describe what you want to work toward
                </label>
                <textarea
                  id="goal-wish"
                  rows={4}
                  required
                  autoFocus
                  value={goalWish}
                  onChange={(e) => setGoalWish(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && goalWish.trim() && !loadingStep && !draftingPlan) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  disabled={loadingStep || draftingPlan}
                  placeholder="Write whatever is on your mind..."
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 resize-none disabled:bg-slate-50"
                />
              </div>

              {personalMemory.length > 0 && !loadingStep && !draftingPlan && (
                <p className="text-[11px] text-slate-500">
                  Canopy will hold {personalMemory.length} personal{' '}
                  {personalMemory.length === 1 ? 'note' : 'notes'} lightly while building this with you.
                </p>
              )}

              {(loadingStep || draftingPlan) && (
                <ThinkingSteps
                  phases={draftingPlan ? DRAFT_PHASES : CHECKLIST_PHASES}
                  compact
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loadingStep || draftingPlan}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
                >
                  Cancel
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingStep || draftingPlan || !goalWish.trim()}
                    onClick={() => {
                      void draftPlanWithHistory([]);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Zap className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Instant Plan</span>
                  </button>
                  <button
                    type="submit"
                    disabled={loadingStep || draftingPlan || !goalWish.trim()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <span>{loadingStep ? 'Building checklist...' : '2-Step Checklist'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </form>
          )}

          {stage === 'checklist' && currentStep && (
            <form
              key={`step-${currentStep.stepNumber}`}
              onSubmit={handleContinueChecklist}
              className="canopy-fade-up space-y-5"
            >
              {flowError && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-3.5 text-xs text-rose-800">
                  {flowError}
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 space-y-1">
                <div className="text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">Your goal:</span> {goalWish}
                </div>
                {currentStep.understanding && (
                  <p className="text-xs text-emerald-900 font-medium leading-snug">
                    {currentStep.understanding}
                  </p>
                )}
              </div>

              <ChecklistStepFields
                step={currentStep}
                selectedIds={selectedIds}
                customNote={customNote}
                disabled={loadingStep || draftingPlan}
                noteInputId="checklist-custom-note"
                noteLabel="Anything else in your own words? (optional)"
                notePlaceholder="Add context or answer differently if none of these quite fit..."
                onToggleOption={toggleOption}
                onChangeCustomNote={setCustomNote}
              />

              {(loadingStep || draftingPlan) && (
                <ThinkingSteps
                  phases={draftingPlan ? DRAFT_PHASES : CHECKLIST_PHASES}
                  compact
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={loadingStep || draftingPlan}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>

                <div className="flex items-center gap-2">
                  {!currentStep.readyToDraft && canAdvanceCurrentStep && (
                    <button
                      type="button"
                      onClick={handleDraftEarly}
                      disabled={loadingStep || draftingPlan}
                      className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg whitespace-nowrap"
                    >
                      {draftingPlan ? 'Drafting...' : 'Draft Plan Now'}
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={loadingStep || draftingPlan || !canAdvanceCurrentStep}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {currentStep.readyToDraft ? (
                      <>
                        <Compass className="h-3.5 w-3.5" />
                        <span>{draftingPlan ? 'Drafting plan...' : 'Draft My Plan'}</span>
                      </>
                    ) : (
                      <>
                        <span>{loadingStep ? 'Adapting step 2...' : 'Next'}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}

          {stage === 'ready' && createdGoal && (
            <div className="canopy-fade-up space-y-5">
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-1">
                <div className="text-xs font-medium text-emerald-800">
                  {createdGoal.category} · {formatCadenceLabel(createdGoal.cadence)}
                </div>
                <div className="font-display text-lg font-bold text-slate-900">
                  {createdGoal.title}
                </div>
                {createdGoal.purpose && (
                  <p className="text-xs text-slate-600 pt-0.5">{createdGoal.purpose}</p>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
                  <div className="font-semibold text-slate-500">Your starting rhythm</div>
                  <div className="text-sm font-medium text-slate-900">{createdGoal.rootPractice}</div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
                  <div className="font-semibold text-slate-500">When & where</div>
                  <div className="text-sm text-slate-800">
                    {createdGoal.implementationIntention.cue} · {createdGoal.implementationIntention.when} ·{' '}
                    {createdGoal.implementationIntention.where}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
                  <div className="font-semibold text-slate-500">2-minute version (for low-energy days)</div>
                  <div className="text-sm text-slate-800">{createdGoal.twoMinuteStep}</div>
                </div>
                {createdGoal.branches[0] && (
                  <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                    <div className="font-semibold text-slate-500">
                      First path: {createdGoal.branches[0].title}
                    </div>
                    <ul className="space-y-1 text-slate-700">
                      {createdGoal.branches[0].steps.map((st, idx) => (
                        <li key={st.id} className="text-xs">
                          <span className="font-mono text-slate-400 mr-1.5">0{idx + 1}.</span>
                          {st.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-500">
                Nothing here is set in stone—every step gently teaches Canopy what works for you, and you can reshape anything in plain words anytime.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => downloadGoalCalendarIcs(createdGoal)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                >
                  <CalendarPlus className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Calendar Cue</span>
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {onLogFirstWin && (
                    <button
                      type="button"
                      onClick={() => {
                        onLogFirstWin(createdGoal);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Log 2-Min First Win</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                  >
                    Go to Today
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
