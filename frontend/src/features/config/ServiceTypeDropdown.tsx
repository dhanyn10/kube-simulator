import { Check } from 'lucide-react';
import { classNames } from '@/lib/utils';
import {
  SERVICE_TYPE_OPTIONS,
  getServiceTypeOptionClasses,
} from './serviceSectionHelpers';
import type { ServiceTypeOption } from './serviceSectionHelpers';
import { ServiceDropdownShell, useServiceDropdownState } from './ServiceDropdownShell';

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
      className={classNames(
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
