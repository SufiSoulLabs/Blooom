import { ArrowRight, Check, X } from 'lucide-react';
import type { LearnedInsightDraft, MemoryInsight, PlanDiffItem } from '../types.ts';

interface PlanChangePreviewProps {
  title?: string;
  reply: string;
  diffs: PlanDiffItem[];
  learnedInsight?: LearnedInsightDraft;
  personalMemory?: MemoryInsight[];
  applyLabel?: string;
  discardLabel?: string;
  onApply: () => void;
  onDiscard: () => void;
}

export function PlanChangePreview({
  title = 'Proposed Plan Update',
  reply,
  diffs,
  learnedInsight,
  personalMemory = [],
  applyLabel = 'Apply Update',
  discardLabel = 'Discard',
  onApply,
  onDiscard,
}: PlanChangePreviewProps) {
  const superseded = learnedInsight?.supersedesMemoryId
    ? personalMemory.find((m) => m.id === learnedInsight.supersedesMemoryId)
    : undefined;

  return (
    <div className="canopy-fade-up bg-white border border-emerald-300 rounded-xl p-4 space-y-3.5">
      <div className="space-y-1">
        <div className="text-xs font-semibold text-emerald-800">{title}</div>
        <p className="text-xs text-slate-700 leading-relaxed">{reply}</p>
      </div>

      {diffs.length > 0 ? (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
          {diffs.map((diff, idx) => (
            <div key={`${diff.fieldLabel}-${idx}`} className="px-3.5 py-2.5 bg-slate-50/50 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">{diff.fieldLabel}</div>
              {diff.kind === 'update' && diff.before ? (
                <div className="space-y-1 text-xs">
                  <div className="text-slate-400 line-through leading-snug">{diff.before}</div>
                  <div className="flex items-start gap-1.5 text-emerald-900 font-medium leading-snug">
                    <ArrowRight className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{diff.after}</span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-emerald-900 font-medium leading-snug">
                  + {diff.after}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Your current plan stays steady—this note will be saved in your history.
        </p>
      )}

      {learnedInsight && learnedInsight.fact && (
        <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 space-y-1">
          <div>
            <span className="font-semibold text-slate-800">Will note lightly:</span>{' '}
            {learnedInsight.fact}
          </div>
          {superseded && (
            <div className="text-slate-500">
              <span className="font-medium text-slate-700">Replacing older note:</span>{' '}
              <span className="line-through">{superseded.fact}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onDiscard}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap"
        >
          <X className="h-3.5 w-3.5" />
          <span>{discardLabel}</span>
        </button>
        <button
          type="button"
          onClick={onApply}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
        >
          <Check className="h-3.5 w-3.5" />
          <span>{applyLabel}</span>
        </button>
      </div>
    </div>
  );
}
