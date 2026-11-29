import { Check, Circle, Sprout } from 'lucide-react';
import type { Branch, BranchStep, Goal } from '../types.ts';

interface BranchTreeCanvasProps {
  goal: Goal;
  onToggleStep: (branchId: string, stepId: string) => void;
  selectedBranchId: string | null;
  onSelectBranch: (branchId: string) => void;
  onEvolveBranches: () => void;
  isEvolving: boolean;
}

export function BranchTreeCanvas({
  goal,
  onToggleStep,
  selectedBranchId,
  onSelectBranch,
  onEvolveBranches,
  isEvolving,
}: BranchTreeCanvasProps) {
  const branches = goal.branches;
  const laneHeight = 96;
  const paddingY = 24;
  const svgHeight = Math.max(160, branches.length * laneHeight + paddingY * 2);
  const rootY = svgHeight / 2;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Evolving Branch Map
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Zoom out to see how your root practice grows into progressive improvement branches.
          </p>
        </div>
        <button
          type="button"
          onClick={onEvolveBranches}
          disabled={isEvolving}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Sprout className="h-3.5 w-3.5" />
          <span>{isEvolving ? 'Growing branches...' : 'Evolve Next Branch'}</span>
        </button>
      </div>

      {branches.length === 0 ? (
        <div className="py-10 text-center space-y-3">
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Your root practice <span className="font-medium text-slate-900">“{goal.rootPractice}”</span> is ready to branch into next-level improvements.
          </p>
          <button
            type="button"
            onClick={onEvolveBranches}
            disabled={isEvolving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
          >
            <Sprout className="h-3.5 w-3.5" />
            <span>{isEvolving ? 'Generating...' : 'Suggest First Branches'}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mobile-safe stacked progression view */}
          <div className="md:hidden pt-4 space-y-3">
            {branches.map((branch: Branch) => {
              const doneCount = branch.steps.filter((s) => s.completed).length;
              return (
                <div
                  key={branch.id}
                  className="border border-slate-200 rounded-lg p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">{branch.title}</span>
                    <span className="font-mono tabular-nums text-xs text-slate-500">
                      {doneCount}/{branch.steps.length}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {branch.steps.map((step: BranchStep) => (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => onToggleStep(branch.id, step.id)}
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md border text-left text-xs ${
                          step.completed
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {step.completed ? (
                          <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                        )}
                        <span className="truncate">{step.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop SVG tree */}
          <div className="hidden md:block pt-5 overflow-x-auto">
            <div className="min-w-[640px] relative grid grid-cols-[180px_80px_1fr] items-stretch">
              <div className="flex items-center justify-center pr-2">
                <div className="w-full border border-emerald-200 bg-emerald-50/60 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-emerald-800">Root Practice</div>
                  <div className="text-xs font-semibold text-slate-900 mt-1 leading-snug">
                    {goal.rootPractice}
                  </div>
                </div>
              </div>

              <div className="relative" style={{ height: `${svgHeight}px` }}>
                <svg
                  viewBox={`0 0 80 ${svgHeight}`}
                  className="w-full h-full overflow-visible"
                  aria-hidden="true"
                >
                  {branches.map((branch, index) => {
                    const targetY = paddingY + index * laneHeight + laneHeight / 2;
                    const completedSteps = branch.steps.filter((s) => s.completed).length;
                    const hasProgress = completedSteps > 0;
                    const isSelected = selectedBranchId === branch.id;
                    const strokeColor = isSelected || hasProgress ? '#059669' : '#CBD5E1';
                    const strokeWidth = isSelected ? 2.25 : hasProgress ? 1.75 : 1.25;
                    return (
                      <path
                        key={branch.id}
                        d={`M 0 ${rootY} C 40 ${rootY}, 40 ${targetY}, 80 ${targetY}`}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                      />
                    );
                  })}
                </svg>
              </div>

              <div
                className="flex flex-col justify-between"
                style={{ paddingTop: `${paddingY}px`, paddingBottom: `${paddingY}px` }}
              >
                {branches.map((branch: Branch) => {
                  const isSelected = selectedBranchId === branch.id;
                  const doneCount = branch.steps.filter((s) => s.completed).length;
                  return (
                    <div
                      key={branch.id}
                      style={{ minHeight: `${laneHeight}px` }}
                      className="flex items-center gap-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectBranch(branch.id)}
                        className={`w-44 shrink-0 text-left px-3 py-2.5 rounded-lg border transition-colors ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/50'
                            : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate">{branch.theme}</span>
                          <span className="font-mono tabular-nums shrink-0">
                            {doneCount}/{branch.steps.length}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-900 mt-0.5 truncate">
                          {branch.title}
                        </div>
                      </button>

                      <div className="flex items-center flex-1 gap-2 overflow-x-auto py-1">
                        {branch.steps.map((step: BranchStep, sIdx: number) => {
                          const isNextUp =
                            !step.completed &&
                            branch.steps.slice(0, sIdx).every((prev) => prev.completed);
                          return (
                            <div key={step.id} className="flex items-center gap-2 shrink-0">
                              <div
                                className={`h-px w-4 ${
                                  step.completed ? 'bg-emerald-500' : 'bg-slate-200'
                                }`}
                                aria-hidden="true"
                              />
                              <button
                                type="button"
                                onClick={() => onToggleStep(branch.id, step.id)}
                                title={`${step.title} — ${step.detail}`}
                                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left transition-all max-w-[185px] ${
                                  step.completed
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                                    : isNextUp
                                      ? 'border-emerald-600 bg-white text-slate-900 hover:bg-emerald-50/40'
                                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                                }`}
                              >
                                {step.completed ? (
                                  <span className="h-4 w-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                                  </span>
                                ) : (
                                  <Circle
                                    className={`h-4 w-4 shrink-0 ${
                                      isNextUp ? 'text-emerald-600' : 'text-slate-300'
                                    }`}
                                  />
                                )}
                                <span className="text-xs font-medium truncate">{step.title}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {(() => {
            const spotlight = branches.find((b) => b.id === selectedBranchId);
            if (!spotlight) return null;
            const nextStep = spotlight.steps.find((s) => !s.completed);
            return (
              <div className="canopy-fade-up mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-xs">
                <div className="space-y-0.5 max-w-2xl">
                  <div className="font-semibold text-slate-900">
                    {spotlight.title}{' '}
                    <span className="font-normal text-slate-400">· {spotlight.theme}</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{spotlight.rationale}</p>
                </div>
                {nextStep && (
                  <div className="text-slate-500 shrink-0">
                    <span className="font-semibold text-emerald-800">Next up:</span> {nextStep.title}
                  </div>
                )}
              </div>
            );
          })()}
        </>
      )}
    </section>
  );
}
