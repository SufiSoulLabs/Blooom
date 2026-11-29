import { useEffect, useState } from 'react';
import { Bell, Check, RotateCcw, Trash2, X } from 'lucide-react';
import type { AdaptationStyle, MemoryCategory, MemoryInsight } from '../types.ts';
import { formatDisplayDate } from '../utils/streaks.ts';
import { getMemoryMaturity, getMemoryMaturityLabel } from '../utils/adaptation.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface SettingsModalProps {
  personalMemory: MemoryInsight[];
  adaptationStyle: AdaptationStyle;
  onChangeAdaptationStyle: (style: AdaptationStyle) => void;
  onConfirmMemory: (memoryId: string) => void;
  onDeleteMemory: (memoryId: string) => void;
  onClearMemory: () => void;
  onClose: () => void;
  onRestoreStarter: () => void;
  onClearAll: () => void;
}

const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  rhythm: 'Rhythm',
  preference: 'Preference',
  friction: 'Friction',
  motivation: 'Motivation',
};

const ADAPTATION_OPTIONS: Array<{
  id: AdaptationStyle;
  label: string;
  description: string;
}> = [
  {
    id: 'curious',
    label: 'Curious',
    description: 'Holds assumptions lightly, keeps variety high, and invites fresh directions often.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Adapts steadily as patterns repeat while always leaving room for you to change.',
  },
  {
    id: 'close_fit',
    label: 'Close Fit',
    description: 'Leans closely into steady patterns while still letting you shift anytime.',
  },
];

export function SettingsModal({
  personalMemory,
  adaptationStyle,
  onChangeAdaptationStyle,
  onConfirmMemory,
  onDeleteMemory,
  onClearMemory,
  onClose,
  onRestoreStarter,
  onClearAll,
}: SettingsModalProps) {
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'Browser notifications unavailable in this environment.';
    }
    return Notification.permission === 'granted'
      ? 'Browser cue reminders are enabled.'
      : Notification.permission === 'denied'
        ? 'Notifications are blocked in browser settings. Use .ics Calendar export instead.'
        : 'Optional: enable browser notifications for active cue reminders.';
  });

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleEnableNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setNotifStatus('Browser cue reminders are enabled.');
      new Notification('Canopy Cue Reminders Active', {
        body: 'External cues are ready alongside your Calendar (.ics) exports.',
      });
    } else {
      setNotifStatus('Permission declined. You can always export recurring .ics calendar cues.');
    }
  }

  const activeStyleInfo =
    ADAPTATION_OPTIONS.find((o) => o.id === adaptationStyle) ?? ADAPTATION_OPTIONS[1];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="canopy-fade-up w-full max-w-lg max-h-[88vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <h2 id="settings-modal-title" className="font-display text-base font-semibold text-slate-900">
            Workspace Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {/* Adaptation Style */}
          <div className="space-y-2.5">
            <div>
              <div className="text-xs font-semibold text-slate-800">How Closely Canopy Adapts</div>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                People evolve—choose how lightly or closely Canopy should lean on past patterns.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {ADAPTATION_OPTIONS.map((opt) => {
                const selected = adaptationStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAdaptationStyle(opt.id)}
                    className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {activeStyleInfo.description}
            </p>
          </div>

          {/* Personal Memory Manager */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-800">What Canopy Has Noticed</div>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Single observations stay light until they repeat, and older notes fade naturally. Confirm what still fits or clear anything you’ve outgrown.
                </p>
              </div>
              {personalMemory.length > 0 && (
                <button
                  type="button"
                  onClick={onClearMemory}
                  className="text-[11px] font-medium text-slate-500 hover:text-rose-700 whitespace-nowrap shrink-0"
                >
                  Clear all
                </button>
              )}
            </div>

            {personalMemory.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                Nothing noted yet—as you check in and tell Canopy what clicks or gets in the way, gentle patterns appear here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {personalMemory.map((item) => {
                  const maturity = getMemoryMaturity(item);
                  const maturityLabel = getMemoryMaturityLabel(maturity);
                  const count = item.evidenceCount ?? 1;
                  return (
                    <div key={item.id} className="px-3.5 py-3 space-y-2">
                      <div className="space-y-0.5">
                        <p className="text-xs text-slate-800 leading-snug">{item.fact}</p>
                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5">
                          <span
                            className={
                              maturity === 'steady'
                                ? 'text-emerald-700 font-medium'
                                : maturity === 'fading'
                                  ? 'text-amber-700 font-medium'
                                  : 'text-slate-500'
                            }
                          >
                            {maturityLabel}
                            {count >= 2 ? ` (${count}x)` : ''}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{MEMORY_CATEGORY_LABELS[item.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDisplayDate(item.lastConfirmedAt || item.learnedAt)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onConfirmMemory(item.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-900"
                        >
                          <Check className="h-3 w-3" />
                          <span>Still true</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(item.id)}
                          className="text-[11px] font-medium text-slate-400 hover:text-rose-700"
                        >
                          Not me anymore
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-800">Home Screen App</div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Install Canopy on your phone or desktop so daily check-ins take three seconds — even offline.
            </p>
            <PWAInstallButton variant="settings" />
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-800">Reminders</div>
            <p className="text-xs text-slate-500 leading-relaxed">{notifStatus}</p>
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <Bell className="h-3.5 w-3.5 text-emerald-700" />
              <span>Enable Browser Reminders</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="text-xs font-semibold text-slate-800">Workspace Data</div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onRestoreStarter();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Load Sample Goals</span>
              </button>

              {confirmClearAll ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClearAll(false);
                      onClose();
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg whitespace-nowrap"
                  >
                    Confirm Clear Workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Start Fresh (Empty)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
