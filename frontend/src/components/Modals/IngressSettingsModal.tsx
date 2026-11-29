import { useEffect, useState } from 'react';
import { Globe, Route, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Modal } from '@/components/Modals/Modal';
import { IngressPathsForm } from '@/components/Config/IngressPathsForm';
import {
  IngressBackendSection,
  IngressClassSection,
  IngressEnvironmentSection,
  IngressHostSection,
  IngressTlsSection,
  type IngressSectionProps,
} from '@/components/Config/IngressConfigSections';

export type IngressSettingsTab = 'general' | 'paths';

interface IngressSettingsModalProps extends IngressSectionProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly initialTab?: IngressSettingsTab;
}

const TABS: ReadonlyArray<{
  readonly value: IngressSettingsTab;
  readonly label: string;
  readonly icon: typeof Globe;
}> = [
  { value: 'general', label: 'General', icon: SlidersHorizontal },
  { value: 'paths', label: 'Paths', icon: Route },
];

const getTabClass = (isSelected: boolean): string =>
  cn(
    'w-full flex items-center gap-2 px-2.5 py-2 rounded border text-xs font-mono transition-colors',
    isSelected
      ? 'bg-rose-500/15 text-rose-400 border-rose-500/40'
      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-500/10'
  );

/**
 * Unified Ingress settings dialog with General and Paths sections.
 */
export const IngressSettingsModal = ({
  isOpen,
  onClose,
  initialTab = 'general',
  ...sectionProps
}: IngressSettingsModalProps) => {
  const [activeTab, setActiveTab] = useState<IngressSettingsTab>(initialTab);

  useEffect(() => {
    if (isOpen) setActiveTab(initialTab);
  }, [isOpen, initialTab]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Ingress Settings"
      subtitle={`${activeTab === 'paths' ? 'Routing paths' : 'General configuration'} for this Ingress`}
      icon={Globe}
      iconColorClass="text-rose-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[75vh]"
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-mono hover:bg-rose-500/20"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="flex gap-4 min-h-0" data-testid="ingress-settings-modal-content">
        <nav className="w-28 shrink-0 space-y-1 border-r border-slate-500/20 pr-2" aria-label="Ingress settings sections">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                data-testid={`ingress-tab-${tab.value}`}
                aria-pressed={isSelected}
                aria-current={isSelected ? 'page' : undefined}
                onClick={() => setActiveTab(tab.value)}
                className={getTabClass(isSelected)}
              >
                <Icon size={14} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex-1 space-y-4">
          {activeTab === 'general' ? (
            <>
              <IngressEnvironmentSection {...sectionProps} forceVisible />
              <IngressHostSection {...sectionProps} forceVisible />
              <IngressTlsSection {...sectionProps} forceVisible />
              <IngressBackendSection {...sectionProps} forceVisible />
              <IngressClassSection {...sectionProps} forceVisible />
              <div className="text-[10px] text-slate-400 border-t border-slate-500/20 pt-3">
                Use the Paths tab to add or edit additional routing rules.
              </div>
            </>
          ) : (
            <IngressPathsForm
              selectedNode={sectionProps.selectedNode}
              performUpdate={sectionProps.performUpdate}
            />
          )}
        </div>
      </div>
    </Modal>
  );
};
