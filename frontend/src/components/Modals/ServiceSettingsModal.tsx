import { useEffect, useState } from 'react';
import { Network, Server, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Modal } from '@/components/Modals/Modal';
import {
  ServiceExposureSection,
  ServiceGeneralSection,
  type ServiceSectionProps,
} from '@/components/Config/ServiceConfigSections';

export type ServiceSettingsTab = 'general' | 'exposure';

interface ServiceSettingsModalProps extends ServiceSectionProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly initialTab?: ServiceSettingsTab;
}

const TABS: ReadonlyArray<{
  readonly value: ServiceSettingsTab;
  readonly label: string;
  readonly icon: typeof Server;
}> = [
  { value: 'general', label: 'General', icon: SlidersHorizontal },
  { value: 'exposure', label: 'Exposure', icon: Network },
];

const getTabClass = (isSelected: boolean): string =>
  cn(
    'w-full flex items-center gap-2 px-2.5 py-2 rounded border text-xs font-mono transition-colors',
    isSelected
      ? 'bg-amber-500/15 text-amber-400 border-amber-500/40'
      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-500/10'
  );

/**
 * Unified Service settings dialog with General and Exposure sections.
 */
export const ServiceSettingsModal = ({
  isOpen,
  onClose,
  initialTab = 'general',
  ...sectionProps
}: ServiceSettingsModalProps) => {
  const [activeTab, setActiveTab] = useState<ServiceSettingsTab>(initialTab);

  useEffect(() => {
    if (isOpen) setActiveTab(initialTab);
  }, [isOpen, initialTab]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Service Settings"
      subtitle={`${activeTab === 'exposure' ? 'Node access and traffic routing' : 'General configuration'} for this Service`}
      icon={Server}
      iconColorClass="text-amber-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[75vh]"
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-400 text-xs font-mono hover:bg-amber-500/20"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="flex gap-4 min-h-0" data-testid="service-settings-modal-content">
        <nav className="w-28 shrink-0 space-y-1 border-r border-slate-500/20 pr-2" aria-label="Service settings sections">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                data-testid={`service-tab-${tab.value}`}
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
            <ServiceGeneralSection {...sectionProps} />
          ) : (
            <ServiceExposureSection {...sectionProps} />
          )}
        </div>
      </div>
    </Modal>
  );
};
