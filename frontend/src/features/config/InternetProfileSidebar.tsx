import { Activity, Gauge, Layers } from 'lucide-react';
import { classNames } from '@/lib/utils';

export type InternetProfileTab = 'traffic' | 'weight' | 'combine';

interface InternetProfileSidebarProps {
  readonly activeTab: InternetProfileTab;
  readonly onSelectTab: (tab: InternetProfileTab) => void;
  readonly isDark: boolean;
}

const TABS: ReadonlyArray<{ readonly id: InternetProfileTab; readonly label: string; readonly Icon: typeof Activity }> = [
  { id: 'traffic', label: 'Traffic', Icon: Activity },
  { id: 'weight', label: 'Weight', Icon: Gauge },
  { id: 'combine', label: 'Combine', Icon: Layers },
];

const getTabStateClass = (isActive: boolean, isDark: boolean): string => {
  if (isActive) return 'bg-blue-500/15 text-blue-400 border border-blue-500/40';
  if (isDark) return 'text-slate-400 hover:bg-slate-800 hover:text-slate-200 border border-transparent';
  return 'text-slate-600 hover:bg-slate-100 hover:text-slate-800 border border-transparent';
};

/**
 * Left navigation for the Internet Connection Profile modal. Separates the
 * traffic volume profile, connection weight/mix profile and combined profiles.
 */
export const InternetProfileSidebar = ({
  activeTab,
  onSelectTab,
  isDark,
}: InternetProfileSidebarProps) => (
  <nav
    aria-label="Internet Connection Profile sections"
    className={classNames(
      'w-28 shrink-0 border-r pr-2 space-y-1',
      isDark ? 'border-slate-800' : 'border-slate-200'
    )}
  >
    {TABS.map(({ id, label, Icon }) => {
      const isActive = activeTab === id;
      return (
        <button
          key={id}
          type="button"
          onClick={() => onSelectTab(id)}
          data-testid={`internet-profile-tab-${id}`}
          aria-pressed={isActive}
          className={classNames(
            'w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[11px] font-bold transition-colors',
            getTabStateClass(isActive, isDark)
          )}
        >
          <Icon size={13} />
          <span>{label}</span>
        </button>
      );
    })}
  </nav>
);
