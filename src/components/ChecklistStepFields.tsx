import { Check } from 'lucide-react';
import type { IntakeChecklistStep } from '../types.ts';

interface ChecklistStepFieldsProps {
  step: IntakeChecklistStep;
  selectedIds: string[];
  customNote: string;
  disabled?: boolean;
  noteInputId?: string;
  noteLabel?: string;
  notePlaceholder?: string;
  onToggleOption: (optionId: string) => void;
  onChangeCustomNote: (value: string) => void;
}

export function ChecklistStepFields({
  step,
  selectedIds,
  customNote,
  disabled = false,
  noteInputId = 'checklist-custom-note',
  noteLabel,
  notePlaceholder = 'Add your own words (optional)...',
  onToggleOption,
  onChangeCustomNote,
}: ChecklistStepFieldsProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-sm font-semibold text-slate-900 leading-snug">
          {step.question}
        </div>
        <span className="text-[11px] text-slate-500 shrink-0">
          {step.selectionMode === 'single' ? 'Pick one' : 'Check all that fit'}
        </span>
      </div>

      <div className="space-y-2">
        {step.items.map((item) => {
          const checked = selectedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggleOption(item.id)}
              aria-pressed={checked}
              disabled={disabled}
              className={`w-full text-left flex items-start gap-3 px-3.5 py-2.5 rounded-lg border transition-colors ${
                checked
                  ? 'border-emerald-600 bg-emerald-50/70'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
              }`}
            >
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border transition-colors ${
                  step.selectionMode === 'single' ? 'rounded-full' : 'rounded'
                } ${
                  checked
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-slate-300 bg-white'
                }`}
              >
                {checked && <Check className="h-3 w-3 stroke-[2.5]" />}
              </span>
              <span className="space-y-0.5 min-w-0">
                <span className="block text-xs font-semibold text-slate-900 leading-snug">
                  {item.label}
                </span>
                {item.detail && (
                  <span className="block text-xs text-slate-500 leading-snug">
                    {item.detail}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div>
        {noteLabel && (
          <label
            htmlFor={noteInputId}
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            {noteLabel}
          </label>
        )}
        <input
          id={noteInputId}
          type="text"
          value={customNote}
          onChange={(e) => onChangeCustomNote(e.target.value)}
          disabled={disabled}
          placeholder={notePlaceholder}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
      </div>
    </div>
  );
}
