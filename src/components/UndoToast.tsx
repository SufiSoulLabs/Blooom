import { RotateCcw, X } from 'lucide-react';

interface UndoToastProps {
  message: string;
  canUndo: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}

export function UndoToast({ message, canUndo, onUndo, onDismiss }: UndoToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md pointer-events-none"
    >
      <div className="canopy-toast-in pointer-events-auto flex items-center justify-between gap-3 bg-slate-900 text-white rounded-xl px-4 py-3 shadow-lg border border-slate-800">
        <span className="text-xs font-medium leading-snug truncate">{message}</span>
        <div className="flex items-center gap-2 shrink-0">
          {canUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="p-1 text-slate-400 hover:text-white rounded-md transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
