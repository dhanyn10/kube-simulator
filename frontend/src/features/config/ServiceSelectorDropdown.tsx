import { Check } from 'lucide-react';
import { classNames } from '@/lib/utils';
import {
  buildSelectorUpdatePatch,
  getCategoryBadgeClasses,
  getWorkloadSelectorOptionClasses,
  resolveDisplaySelectorInfo,
} from './serviceSectionHelpers';
import type { SelectorDropdownOption } from './serviceSectionHelpers';
import { ServiceDropdownShell, useServiceDropdownState } from './ServiceDropdownShell';

const ServiceSelectorOptionItem = ({
  opt,
  activeIngressTargets,
  currentSelector,
  colorMode,
  onSelect,
}: {
  opt: SelectorDropdownOption;
  activeIngressTargets: string[];
  currentSelector: string;
  colorMode: string;
  onSelect: (opt: SelectorDropdownOption) => void;
}) => {
  const isSelected =
    opt.category === 'INGRESS'
      ? activeIngressTargets.includes(opt.label)
      : currentSelector === opt.label;

  return (
    <button
      type="button"
      onClick={() => onSelect(opt)}
      className={classNames(
        'w-full text-left p-2 rounded text-xs transition-colors flex items-center justify-between gap-2 font-mono group cursor-pointer',
        getWorkloadSelectorOptionClasses(isSelected, colorMode)
      )}
    >
      <span className="truncate">{opt.label}</span>
      <div className="flex items-center gap-1.5 shrink-0">
        <span
          className={classNames(
            'text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded tracking-wider',
            getCategoryBadgeClasses(opt.category)
          )}
        >
          {opt.category}
        </span>
        {isSelected && <Check size={14} className="text-amber-500 shrink-0" />}
      </div>
    </button>
  );
};

interface ServiceSelectorDropdownTriggerProps {
  readonly displaySelectorText: string;
  readonly displayCategory: string | undefined;
  readonly isSelectorValid: boolean;
}

const ServiceSelectorDropdownTrigger = ({
  displaySelectorText,
  displayCategory,
  isSelectorValid,
}: ServiceSelectorDropdownTriggerProps) => (
  <div className="flex items-center gap-2 overflow-hidden">
    <span
      className={classNames(
        'font-semibold truncate',
        isSelectorValid ? 'text-amber-500' : 'text-rose-400 font-mono tracking-widest'
      )}
    >
      {displaySelectorText}
    </span>
    {displayCategory && (
      <span
        className={classNames(
          'text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded tracking-wider shrink-0',
          getCategoryBadgeClasses(displayCategory)
        )}
      >
        {displayCategory}
      </span>
    )}
  </div>
);

interface ServiceSelectorDropdownMenuProps {
  readonly availableOptions: SelectorDropdownOption[];
  readonly activeIngressTargets: string[];
  readonly currentSelector: string;
  readonly colorMode: string;
  readonly onSelect: (opt: SelectorDropdownOption) => void;
}

const ServiceSelectorDropdownMenu = ({
  availableOptions,
  activeIngressTargets,
  currentSelector,
  colorMode,
  onSelect,
}: ServiceSelectorDropdownMenuProps) => (
  <>
    {availableOptions.map((opt) => (
      <ServiceSelectorOptionItem
        key={`${opt.category}-${opt.label}`}
        opt={opt}
        activeIngressTargets={activeIngressTargets}
        currentSelector={currentSelector}
        colorMode={colorMode}
        onSelect={onSelect}
      />
    ))}
  </>
);

export const ServiceSelectorDropdown = ({
  availableOptions,
  activeIngressTargets,
  currentSelector,
  data,
  colorMode,
  performUpdate,
}: {
  availableOptions: SelectorDropdownOption[];
  activeIngressTargets: string[];
  currentSelector: string;
  data: any;
  colorMode: string;
  performUpdate: (updates: any) => void;
}) => {
  const { isSelectorValid, displaySelectorText, displayCategory } = resolveDisplaySelectorInfo(
    currentSelector,
    availableOptions,
    activeIngressTargets
  );
  const { isOpen, dropdownRef, toggle, close } = useServiceDropdownState();

  return (
    <ServiceDropdownShell
      colorMode={colorMode}
      dropdownRef={dropdownRef}
      isOpen={isOpen}
      onToggle={toggle}
      menuClassName="max-h-56 overflow-y-auto"
      trigger={
        <ServiceSelectorDropdownTrigger
          displaySelectorText={displaySelectorText}
          displayCategory={displayCategory}
          isSelectorValid={isSelectorValid}
        />
      }
    >
      <ServiceSelectorDropdownMenu
        availableOptions={availableOptions}
        activeIngressTargets={activeIngressTargets}
        currentSelector={currentSelector}
        colorMode={colorMode}
        onSelect={(selectedOpt) => {
          performUpdate(buildSelectorUpdatePatch(selectedOpt, data, activeIngressTargets));
          if (selectedOpt.category !== 'INGRESS') close();
        }}
      />
    </ServiceDropdownShell>
  );
};
