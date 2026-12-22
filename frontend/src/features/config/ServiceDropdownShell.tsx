import { useEffect, useRef, useState } from 'react';
import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react';
import { ChevronDown } from 'lucide-react';
import { classNames } from '@/lib/utils';
import {
  getDropdownMenuClasses,
  getDropdownTriggerClasses,
} from './serviceSectionHelpers';

type SetBooleanDispatch = Dispatch<SetStateAction<boolean>>;

const useCloseDropdownOnOutsideClick = (
  dropdownRef: RefObject<HTMLDivElement | null>,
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
  readonly dropdownRef: RefObject<HTMLDivElement | null>;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly trigger: ReactNode;
  readonly children: ReactNode;
  readonly menuClassName?: string;
}

/** Shared trigger/menu shell for Service dropdowns. */
export const ServiceDropdownShell = ({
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
      className={classNames(
        'w-full flex items-center justify-between px-3 py-2 rounded-md border text-xs font-mono transition-all cursor-pointer shadow-sm',
        getDropdownTriggerClasses(colorMode)
      )}
    >
      {trigger}
      <ChevronDown size={14} className={classNames('transition-transform duration-200 opacity-60 shrink-0', isOpen && 'rotate-180')} />
    </button>

    {isOpen && (
      <div
        className={classNames(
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

export interface ServiceDropdownState {
  readonly isOpen: boolean;
  readonly dropdownRef: RefObject<HTMLDivElement | null>;
  readonly toggle: () => void;
  readonly close: () => void;
}

export const useServiceDropdownState = (): ServiceDropdownState => {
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
