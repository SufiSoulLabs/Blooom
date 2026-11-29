import { useState } from 'react';
import { ArrowRight, Zap } from 'lucide-react';

interface WelcomeCanvasProps {
  onStartWithWish: (wish: string, instantDraft?: boolean) => void;
  onLoadSampleWorkspace: () => void;
}

export function WelcomeCanvas({
  onStartWithWish,
  onLoadSampleWorkspace,
}: WelcomeCanvasProps) {
  const [wish, setWish] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!wish.trim()) return;
    onStartWithWish(wish.trim(), false);
  }

  return (
    <div className="canopy-fade-up space-y-8 py-4 sm:py-8">
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-8">
        <div className="max-w-2xl space-y-2.5">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
            Start with anything you want to change, build, or feel.
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Write freely in your own words. Canopy adapts a crisp 2-step checklist around your real life—or drafts a gentle starting plan right away so you can log your first win in under a minute.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="max-w-2xl space-y-4">
          <div>
            <label htmlFor="welcome-goal-wish" className="block text-xs font-semibold text-slate-800 mb-2">
              What’s on your mind right now?
            </label>
            <textarea
              id="welcome-goal-wish"
              rows={4}
              required
              autoFocus
              value={wish}
              onChange={(e) => setWish(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && wish.trim()) {
                  e.preventDefault();
                  onStartWithWish(wish.trim(), false);
                }
              }}
              placeholder="Write anything in your own words..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 resize-none transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onLoadSampleWorkspace}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              Or explore with sample goals first
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!wish.trim()}
                onClick={() => {
                  if (!wish.trim()) return;
                  onStartWithWish(wish.trim(), true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5 text-emerald-700" />
                <span>Instant Plan</span>
              </button>
              <button
                type="submit"
                disabled={!wish.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>2-Step Checklist</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </form>

        <div className="pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">01. Evolving checklists</div>
            <p className="text-slate-500 leading-relaxed">
              Every step adapts directly to your previous picks—never generic templates.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">02. Preview every change</div>
            <p className="text-slate-500 leading-relaxed">
              See exact Before and After updates with one-click Undo whenever your plan adapts.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">03. Guilt-free bounce-back</div>
            <p className="text-slate-500 leading-relaxed">
              Miss a few days? Reset gently with a 2-minute floor or lighter reentry step.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
