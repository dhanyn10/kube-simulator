import { useEffect, useState } from 'react';
import type React from 'react';
import { cn } from '@/lib/utils';
import { Modal } from '@/components/Modals/Modal';

type Accent = 'amber' | 'rose';

export interface SettingsModalTab<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon: React.ElementType;
  readonly tabSubtitle: string;
}

interface AccentStyles {
  readonly selectedTab: string;
  readonly doneButton: string;
}

const SETTINGS_SUFFIX = ' Settings';
const UNSELECTED_TAB_CLASS = 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-500/10';

const ACCENT_STYLES: Record<Accent, AccentStyles> = {
  amber: {
    selectedTab: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
    doneButton: 'border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20',
  },
  rose: {
    selectedTab: 'bg-rose-500/15 text-rose-400 border-rose-500/40',
    doneButton: 'border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20',
  },
};

interface SettingsModalShellProps<T extends string> {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly icon: React.ElementType;
  readonly iconColorClass: string;
  readonly accent: Accent;
  readonly tabs: ReadonlyArray<SettingsModalTab<T>>;
  readonly activeTab: T;
  readonly onTabChange: (tab: T) => void;
  readonly testIdPrefix: string;
  readonly children: React.ReactNode;
}

export interface SettingsTabsState<T extends string> {
  readonly activeTab: T;
  readonly setActiveTab: (tab: T) => void;
}

/** Shared tab state that follows the tab requested when the dialog opens. */
export function useSettingsTabs<T extends string>(isOpen: boolean, initialTab: T): SettingsTabsState<T> {
  const [activeTab, setActiveTab] = useState<T>(initialTab);

  useEffect(() => {
    if (isOpen) setActiveTab(initialTab);
  }, [isOpen, initialTab]);

  return { activeTab, setActiveTab };
}

const resolveResourceLabel = (title: string): string =>
  title.endsWith(SETTINGS_SUFFIX) ? title.slice(0, -SETTINGS_SUFFIX.length) : title;

const getTabClass = (isSelected: boolean, styles: AccentStyles): string =>
  cn(
    'w-full flex items-center gap-2 px-2.5 py-2 rounded border text-xs font-mono transition-colors',
    isSelected ? styles.selectedTab : UNSELECTED_TAB_CLASS
  );

/** Shared shell for tabbed resource settings dialogs. */
export function SettingsModalShell<T extends string>({
  isOpen,
  onClose,
  title,
  icon,
  iconColorClass,
  accent,
  tabs,
  activeTab,
  onTabChange,
  testIdPrefix,
  children,
}: SettingsModalShellProps<T>) {
  const styles = ACCENT_STYLES[accent];
  const activeTabConfig = tabs.find((tab) => tab.value === activeTab) ?? tabs[0];
  const resourceLabel = resolveResourceLabel(title);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={`${activeTabConfig.tabSubtitle} for this ${resourceLabel}`}
      icon={icon}
      iconColorClass={iconColorClass}
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[75vh]"
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className={cn('px-4 py-1.5 rounded border text-xs font-mono', styles.doneButton)}
          >
            Done
          </button>
        </div>
      }
    >
      <div className="flex gap-4 min-h-0" data-testid={`${testIdPrefix}-settings-modal-content`}>
        <nav className="w-28 shrink-0 space-y-1 border-r border-slate-500/20 pr-2" aria-label={`${resourceLabel} settings sections`}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isSelected = tab.value === activeTab;
            return (
              <button
                key={tab.value}
                type="button"
                data-testid={`${testIdPrefix}-tab-${tab.value}`}
                aria-pressed={isSelected}
                aria-current={isSelected ? 'page' : undefined}
                onClick={() => onTabChange(tab.value)}
                className={getTabClass(isSelected, styles)}
              >
                <Icon size={14} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex-1 space-y-4">{children}</div>
      </div>
    </Modal>
  );
}
