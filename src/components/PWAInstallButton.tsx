import { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';

interface PWAInstallButtonProps {
  variant?: 'header' | 'settings';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <p className="text-xs text-emerald-800 font-medium">
          Installed on this device — open Canopy straight from your home screen for 3-second check-ins.
        </p>
      );
    }
    return null;
  }

  // Native Chromium / Android / Desktop install prompt
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={
          variant === 'header'
            ? 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap'
        }
      >
        <Download
          className={`h-3.5 w-3.5 shrink-0 ${
            variant === 'settings' ? 'text-white' : 'text-emerald-700'
          }`}
        />
        <span>{variant === 'header' ? 'Install App' : 'Install on Home Screen'}</span>
      </button>
    );
  }

  // iOS Safari guided flow (and Settings fallback guide for browsers without beforeinstallprompt)
  if (isIOS || variant === 'settings') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
          <span>{isIOS ? 'Add to Home Screen' : 'Install Canopy App'}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
          >
            <div className="canopy-fade-up w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-lg p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="font-display text-base font-semibold text-slate-900"
                  >
                    {isIOS ? 'Add Canopy to Home Screen' : 'Install Canopy on This Device'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Open Canopy in one tap so daily check-ins take three seconds.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="font-mono text-slate-400 shrink-0">01.</span>
                    <span>
                      Tap the <Share className="inline h-3.5 w-3.5 text-emerald-700 -mt-0.5 mx-0.5" />{' '}
                      <strong className="font-semibold text-slate-900">Share</strong> button in Safari’s toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono text-slate-400 shrink-0">02.</span>
                    <span>
                      Scroll down and choose{' '}
                      <strong className="font-semibold text-slate-900">Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono text-slate-400 shrink-0">03.</span>
                    <span>
                      Tap <strong className="font-semibold text-slate-900">Add</strong> — Canopy opens full-screen like a native app.
                    </span>
                  </li>
                </ol>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed">
                  Open this page in Chrome, Edge, or Safari on your phone and choose{' '}
                  <strong className="font-semibold text-slate-900">Install App</strong> or{' '}
                  <strong className="font-semibold text-slate-900">Add to Home Screen</strong> from the browser menu.
                </p>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="canopy-toast-in fixed bottom-20 lg:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-950 shadow-sm"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-700 shrink-0" />
      <span>Offline — check-ins are saved locally on this device.</span>
    </div>
  );
}
