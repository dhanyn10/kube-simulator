import { useEffect, useRef, useState, type default as React } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  SERVICE_TYPE_OPTIONS,
  buildSelectorUpdatePatch,
  getCategoryBadgeClasses,
  getDropdownMenuClasses,
  getDropdownTriggerClasses,
  getServiceTypeOptionClasses,
  getWorkloadSelectorOptionClasses,
  resolveDisplaySelectorInfo,
} from './serviceSectionHelpers';
import type {
  SelectorDropdownOption,
  ServiceTypeOption,
} from './serviceSectionHelpers';

type SetBooleanDispatch = React.Dispatch<React.SetStateAction<boolean>>;

const useCloseDropdownOnOutsideClick = (
  dropdownRef: React.RefObject<HTMLDivElement | null>,
  setIsOpen: SetBooleanDispatch
): void => {
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    globalThis.document.addEventListener('mousedown', handleClickOutside);
    return () => globalThis.document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownRef, setIsOpen]);
};

interface ServiceDropdownShellProps {
  readonly colorMode: string;
  readonly dropdownRef: React.RefObject<HTMLDivElement | null>;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly trigger: React.ReactNode;
  readonly children: React.ReactNode;
  readonly menuClassName?: string;
}

/** Shared trigger/menu shell for Service dropdowns. */
const ServiceDropdownShell = ({
  colorMode,
  dropdownRef,
  isOpen,
  onToggle,
  trigger,
  children,
  menuClassName,
}: ServiceDropdownShellProps) => (
  <div ref={dropdownRef} className="relative w-full">
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'w-full flex items-center justify-between px-3 py-2 rounded-md border text-xs font-mono transition-all cursor-pointer shadow-sm',
        getDropdownTriggerClasses(colorMode)
      )}
    >
      {trigger}
      <ChevronDown size={14} className={cn('transition-transform duration-200 opacity-60 shrink-0', isOpen && 'rotate-180')} />
    </button>

    {isOpen && (
      <div
        className={cn(
          'absolute left-0 right-0 top-full mt-1.5 z-50 rounded-md border shadow-xl p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-100',
          getDropdownMenuClasses(colorMode),
          menuClassName
        )}
      >
        {children}
      </div>
    )}
  </div>
);

interface ServiceDropdownState {
  readonly isOpen: boolean;
  readonly dropdownRef: React.RefObject<HTMLDivElement | null>;
  readonly toggle: () => void;
  readonly close: () => void;
}

const useServiceDropdownState = (): ServiceDropdownState => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  useCloseDropdownOnOutsideClick(dropdownRef, setIsOpen);

  return {
    isOpen,
    dropdownRef,
    toggle: () => setIsOpen((prev) => !prev),
    close: () => setIsOpen(false),
  };
};

const ServiceTypeOptionItem = ({
  option,
  currentServiceType,
  colorMode,
  onSelect,
}: {
  option: ServiceTypeOption;
  currentServiceType: string;
  colorMode: string;
  onSelect: (value: ServiceTypeOption['value']) => void;
}) => {
  const isSelected = currentServiceType === option.value;
  const isDisabled = Boolean(option.disabled);

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => {
        if (!isDisabled) onSelect(option.value);
      }}
      className={cn(
        'w-full text-left p-2 rounded text-xs transition-colors flex items-start justify-between gap-2 group',
        getServiceTypeOptionClasses(isDisabled, isSelected, colorMode)
      )}
    >
      <div className="space-y-0.5 pr-1">
        <div className="flex items-center gap-1.5 font-medium font-mono flex-wrap">
          <span>{option.label}</span>
          {isDisabled && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] rounded font-sans uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20">
              Disabled
            </span>
          )}
        </div>
        <p className="text-[10px] opacity-60 leading-tight font-sans">{option.description}</p>
      </div>
      {isSelected && <Check size={14} className="text-amber-500 shrink-0 mt-0.5" />}
    </button>
  );
};

const ServiceTypeDropdownTrigger = ({ label }: { readonly label: string }) => (
  <div className="flex items-center gap-2">
    <span className="font-semibold text-amber-500">{label}</span>
  </div>
);

interface ServiceTypeDropdownMenuProps {
  readonly currentServiceType: string;
  readonly colorMode: string;
  readonly onSelect: (value: ServiceTypeOption['value']) => void;
}

const ServiceTypeDropdownMenu = ({ currentServiceType, colorMode, onSelect }: ServiceTypeDropdownMenuProps) => (
  <>
    {SERVICE_TYPE_OPTIONS.map((option) => (
      <ServiceTypeOptionItem
        key={option.value}
        option={option}
        currentServiceType={currentServiceType}
        colorMode={colorMode}
        onSelect={onSelect}
      />
    ))}
  </>
);

export const ServiceTypeDropdown = ({
  currentServiceType,
  colorMode,
  performUpdate,
}: {
  currentServiceType: string;
  colorMode: string;
  performUpdate: (updates: any) => void;
}) => {
  const selectedServiceTypeOption =
    SERVICE_TYPE_OPTIONS.find((opt) => opt.value === currentServiceType) || SERVICE_TYPE_OPTIONS[0];
  const { isOpen, dropdownRef, toggle, close } = useServiceDropdownState();

  return (
    <ServiceDropdownShell
      colorMode={colorMode}
      dropdownRef={dropdownRef}
      isOpen={isOpen}
      onToggle={toggle}
      trigger={<ServiceTypeDropdownTrigger label={selectedServiceTypeOption.label} />}
    >
      <ServiceTypeDropdownMenu
        currentServiceType={currentServiceType}
        colorMode={colorMode}
        onSelect={(value) => {
          performUpdate({ serviceType: value });
          close();
        }}
      />
    </ServiceDropdownShell>
  );
};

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
      className={cn(
        'w-full text-left p-2 rounded text-xs transition-colors flex items-center justify-between gap-2 font-mono group cursor-pointer',
        getWorkloadSelectorOptionClasses(isSelected, colorMode)
      )}
    >
      <span className="truncate">{opt.label}</span>
      <div className="flex items-center gap-1.5 shrink-0">
        <span
          className={cn(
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
      className={cn(
        'font-semibold truncate',
        isSelectorValid ? 'text-amber-500' : 'text-rose-400 font-mono tracking-widest'
      )}
    >
      {displaySelectorText}
    </span>
    {displayCategory && (
      <span
        className={cn(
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
