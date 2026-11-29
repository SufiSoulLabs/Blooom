import {
  GitBranch,
  Settings,
  Sun,
  X,
} from 'lucide-react';

export type NavTab = 'today' | 'plan';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  doneTodayCount: number;
  scheduledTodayCount: number;
  longestActiveStreak: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Sun }> = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'plan', label: 'Plan & Progress', icon: GitBranch },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  doneTodayCount,
  scheduledTodayCount,
  longestActiveStreak,
  mobileOpen,
  onCloseMobile,
  onOpenSettings,
}: SidebarProps) {
  const content = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200 px-4 py-5">
      <div>
        <div className="flex items-center justify-between px-2 pb-6">
          <button
            type="button"
            onClick={() => {
              onSelectTab('today');
              onCloseMobile();
            }}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
          >
            Canopy
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden p-2 text-slate-500 hover:text-slate-900 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 pt-4 space-y-4 px-2">
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-xs text-slate-500">
            <span>Done today</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {doneTodayCount} / {scheduledTodayCount}
            </span>
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{
                width:
                  scheduledTodayCount > 0
                    ? `${Math.min(100, Math.round((doneTodayCount / scheduledTodayCount) * 100))}%`
                    : '0%',
              }}
            />
          </div>
          <div className="flex items-baseline justify-between text-xs text-slate-500 pt-1">
            <span>Lead streak</span>
            <span className="font-mono tabular-nums font-medium text-emerald-700">
              {longestActiveStreak}d
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <Settings className="h-3.5 w-3.5 shrink-0" />
          <span>Settings</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 w-64 max-w-[80vw] h-full">{content}</div>
        </div>
      )}
    </>
  );
}
