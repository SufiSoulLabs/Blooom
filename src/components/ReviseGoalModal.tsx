import { useEffect, useState } from 'react';
import { Compass, X } from 'lucide-react';
import type { Goal, GoalRevisionResponse, MemoryInsight } from '../types.ts';
import { requestGoalRevision } from '../services/api.ts';
import { formatCadenceLabel } from '../utils/streaks.ts';
import { buildRevisionDiff } from '../utils/planDiff.ts';
import { PlanChangePreview } from './PlanChangePreview.tsx';
import { ThinkingSteps } from './ThinkingSteps.tsx';

interface ReviseGoalModalProps {
  goal: Goal;
  personalMemory: MemoryInsight[];
  behavioralBrief: string;
  onClose: () => void;
  onApplyRevision: (goalId: string, changeRequest: string, revision: GoalRevisionResponse) => void;
}

export function ReviseGoalModal({
  goal,
  personalMemory,
  behavioralBrief,
  onClose,
  onApplyRevision,
}: ReviseGoalModalProps) {
  const [changeRequest, setChangeRequest] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingRevision, setPendingRevision] = useState<{
    requestText: string;
    revision: GoalRevisionResponse;
  } | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!changeRequest.trim()) return;
    setSubmitting(true);
    setError(null);

    try {
      const trimmed = changeRequest.trim();
      const revision = await requestGoalRevision({
        goal,
        changeRequest: trimmed,
        personalMemory,
        behavioralBrief,
      });
      setPendingRevision({ requestText: trimmed, revision });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revise this goal right now.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleConfirmApply() {
    if (!pendingRevision) return;
    onApplyRevision(goal.id, pendingRevision.requestText, pendingRevision.revision);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revise-goal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="canopy-fade-up w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div>
            <h2 id="revise-goal-title" className="font-display text-lg font-semibold text-slate-900">
              {pendingRevision ? 'Preview Plan Changes' : 'Adjust Plan'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {pendingRevision
                ? 'Review the exact updates below before applying them to your goal.'
                : 'Tell Canopy in plain words what you want changed—timing, focus, pace, or direction.'}
            </p>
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

        <div className="overflow-y-auto p-6 space-y-5">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1">
            <div className="text-[11px] text-slate-500">
              {goal.category} · {formatCadenceLabel(goal.cadence)}
            </div>
            <div className="text-sm font-semibold text-slate-900">{goal.title}</div>
            <div className="text-xs text-slate-600">{goal.rootPractice}</div>
          </div>

          {pendingRevision ? (
            <PlanChangePreview
              title="Before & After Preview"
              reply={pendingRevision.revision.reply}
              diffs={buildRevisionDiff(goal, pendingRevision.revision)}
              learnedInsight={pendingRevision.revision.learnedInsight}
              personalMemory={personalMemory}
              applyLabel="Apply Changes"
              discardLabel="Edit Request"
              onApply={handleConfirmApply}
              onDiscard={() => setPendingRevision(null)}
            />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-800">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="revise-input" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  What would you like to change?
                </label>
                <textarea
                  id="revise-input"
                  rows={4}
                  required
                  autoFocus
                  value={changeRequest}
                  onChange={(e) => setChangeRequest(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && changeRequest.trim() && !submitting) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  placeholder="Write freely about how you want this goal or routine to shift..."
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 resize-none"
                />
              </div>

              {submitting && (
                <ThinkingSteps
                  compact
                  phases={[
                    'Reading your requested shift...',
                    'Keeping what still works intact...',
                    'Preparing your before/after preview...',
                  ]}
                />
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !changeRequest.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>{submitting ? 'Preparing preview...' : 'Preview Changes'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
