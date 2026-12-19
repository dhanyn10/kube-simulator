import React, { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { resolveInlineCompletion, SuggestionItem } from '@/activities/terminal';
import { AutocompleteItem } from './AutocompleteItem';
import { centerDropdownItem, resolvePopupLayout, type PopupLayout } from '@/lib/autocompleteUtils';

export interface TerminalCommandFormProps {
  onSubmit: (e: React.SyntheticEvent<HTMLFormElement>) => void;
  commandInput: string;
  onInputChange: (val: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  colorMode: 'dark' | 'light';
  isAutoscroll: boolean;
  onToggleAutoscroll: (val: boolean) => void;
  suggestions: SuggestionItem[];
  isDropdownOpen: boolean;
  selectedIndex: number;
  selectedSubIndex: number;
  hasActiveSelection?: boolean;
  onSelectSuggestion: (item: SuggestionItem, podName?: string) => void;
  onHoverIndex?: (index: number) => void;
  inputRef?: React.RefObject<HTMLInputElement>;
}

const measurePopupLayout = (
  container: HTMLDivElement | null,
  popup: HTMLDivElement | null
): PopupLayout | null => {
  if (!container) return null;
  return resolvePopupLayout({
    containerRect: container.getBoundingClientRect(),
    popupHeight: popup?.offsetHeight || 240,
    viewportWidth: globalThis.innerWidth || 1024,
    viewportHeight: globalThis.innerHeight || 768,
  });
};

export const TerminalCommandForm = ({
  onSubmit,
  commandInput,
  onInputChange,
  onKeyDown,
  colorMode,
  isAutoscroll,
  onToggleAutoscroll,
  suggestions,
  isDropdownOpen,
  selectedIndex,
  selectedSubIndex,
  hasActiveSelection = true,
  onSelectSuggestion,
  onHoverIndex,
  inputRef,
}: TerminalCommandFormProps) => {
  const isDark = colorMode === 'dark';
  const isAwaitingAdminPassword = useFlowStore((state) => state.isAwaitingAdminPassword);
  const setHoveredAutocompletePodName = useFlowStore((state) => state.setHoveredAutocompletePodName);
  const containerRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRefToUse = inputRef ?? internalInputRef;
  const listboxId = useId();
  const [popupLayout, setPopupLayout] = useState<PopupLayout>({ placement: 'above', width: 420 });
  const [isComposing, setIsComposing] = useState(false);
  const [hasCollapsedCaretAtEnd, setHasCollapsedCaretAtEnd] = useState(true);
  const [inputScrollLeft, setInputScrollLeft] = useState(0);
  const activeSuggestionIndex = hasActiveSelection ? selectedIndex : undefined;
  let inlineCompletion = '';
  if (isDropdownOpen && !isAwaitingAdminPassword) {
    inlineCompletion = resolveInlineCompletion(commandInput, suggestions, activeSuggestionIndex);
  }

  const showPopup = !isAwaitingAdminPassword && isDropdownOpen && suggestions.length > 0;
  const activeOptionId = showPopup && selectedIndex >= 0 && suggestions[selectedIndex]
    ? `${listboxId}-option-${selectedIndex}`
    : undefined;
  const ghostCompletion = inlineCompletion && !isComposing && hasCollapsedCaretAtEnd
    ? inlineCompletion
    : '';

  const syncInputState = (input: HTMLInputElement) => {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const collapsedAtEnd = start === null || end === null
      ? true
      : start === end && start === input.value.length;
    setHasCollapsedCaretAtEnd(collapsedAtEnd);
    setInputScrollLeft(input.scrollLeft || 0);
  };

  useEffect(() => {
    if (isDropdownOpen && popupRef.current) {
      centerDropdownItem(popupRef.current, selectedIndex, suggestions.length);
    }
  }, [isDropdownOpen, selectedIndex, suggestions.length]);

  useEffect(() => {
    if (!showPopup) return;
    const updateLayout = () => {
      const layout = measurePopupLayout(containerRef.current, popupRef.current);
      if (!layout) return;
      setPopupLayout(prev => (
        prev.placement === layout.placement && prev.width === layout.width ? prev : layout
      ));
    };
    updateLayout();
    globalThis.addEventListener('resize', updateLayout);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof globalThis.ResizeObserver !== 'undefined') {
      resizeObserver = new globalThis.ResizeObserver(updateLayout);
      if (popupRef.current) resizeObserver.observe(popupRef.current);
      if (containerRef.current) resizeObserver.observe(containerRef.current);
    }
    return () => {
      resizeObserver?.disconnect();
      globalThis.removeEventListener('resize', updateLayout);
    };
  }, [showPopup, suggestions.length]);

  return (
    <div ref={containerRef} className="flex items-center justify-between gap-4 w-full relative">
      {/* Autocomplete Popup Dropdown */}
      {showPopup && (
        <div
          ref={popupRef}
          id={listboxId}
          role="listbox"
          aria-label="Command suggestions"
          data-testid="terminal-autocomplete-popup"
          onMouseLeave={() => setHoveredAutocompletePodName(null)}
          style={{ width: `${popupLayout.width}px` }}
          className={cn(
            "terminal-autocomplete-popup custom-scrollbar absolute left-4",
            popupLayout.placement === 'above' ? "bottom-full mb-1" : "top-full mt-1",
            isDark
              ? "bg-slate-900 border-slate-700 text-slate-200 divide-slate-800"
              : "bg-white border-slate-200 text-slate-800 divide-slate-100"
          )}
        >
          {suggestions.map((item, index) => {
            const isSelected = index === selectedIndex;
            return (
              <AutocompleteItem
                key={`suggestion-${item.value}-${index}`}
                item={item}
                index={index}
                optionId={`${listboxId}-option-${index}`}
                isSelected={isSelected}
                isActiveSelection={hasActiveSelection}
                isDark={isDark}
                selectedSubIndex={selectedSubIndex}
                onSelectSuggestion={onSelectSuggestion}
                onHoverIndex={onHoverIndex}
              />
            );
          })}
          <div
            data-testid="terminal-autocomplete-hint"
            className={cn(
              "sticky bottom-0 px-3 py-1 text-[9px] border-t",
              isDark
                ? "bg-slate-900 text-slate-500 border-slate-800"
                : "bg-white text-slate-400 border-slate-100"
            )}
          >
            Tab accept · ↑↓ navigate · Alt+←→ sub-item · Esc close
          </div>
        </div>
      )}

      <form onSubmit={onSubmit} className={cn(
        "flex-1 flex items-center gap-2 select-text",
        isDark ? "text-slate-300" : "text-slate-700"
      )}>
        <span className={cn("font-bold select-none", isDark ? "text-cyan-400" : "text-cyan-600")}>$</span>
        <div className="relative flex-1 min-w-0 overflow-hidden">
          <input
            ref={inputRefToUse}
            type={isAwaitingAdminPassword ? "password" : "text"}
            role="combobox"
            aria-label={isAwaitingAdminPassword ? "Admin password" : "Kube Console command input"}
            aria-expanded={showPopup}
            aria-controls={showPopup ? listboxId : undefined}
            aria-activedescendant={activeOptionId}
            aria-autocomplete="list"
            value={commandInput}
            onChange={(e) => {
              onInputChange(e.target.value);
              syncInputState(e.target);
            }}
            onKeyDown={onKeyDown}
            onSelect={(e) => syncInputState(e.currentTarget)}
            onScroll={(e) => setInputScrollLeft(e.currentTarget.scrollLeft || 0)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={(e) => {
              setIsComposing(false);
              syncInputState(e.currentTarget);
            }}
            spellCheck="false"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            placeholder={isAwaitingAdminPassword ? "Enter admin password (input hidden)..." : "Type kubectl command (e.g. 'help', 'kubectl get pods')..."}
            className={cn(
              "w-full bg-transparent outline-none border-none font-mono text-[11px] p-0 focus:ring-0",
              isDark ? "text-slate-200 placeholder-slate-700" : "text-slate-800 placeholder-slate-300"
            )}
            data-testid="terminal-cli-input"
          />
          {ghostCompletion && (
            <span
              data-testid="terminal-inline-completion"
              aria-hidden="true"
              style={{ transform: `translateX(-${inputScrollLeft}px)` }}
              className={cn(
                "pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden whitespace-pre select-none font-mono text-[11px]",
                isDark ? "text-slate-600" : "text-slate-400"
              )}
            >
              <span className="invisible">{commandInput}</span>
              <span>{ghostCompletion}</span>
            </span>
          )}
        </div>
      </form>
      <label className={cn(
        "flex items-center gap-1.5 cursor-pointer text-[10px] uppercase font-bold select-none shrink-0 hover:opacity-80",
        isDark ? "text-slate-400" : "text-slate-500"
      )}>
        <input
          type="checkbox"
          checked={isAutoscroll}
          onChange={(e) => onToggleAutoscroll(e.target.checked)}
          className="rounded border-slate-700 bg-slate-900 text-blue-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
          data-testid="autoscroll-checkbox-activity"
        />
        <span>Autoscroll</span>
      </label>
    </div>
  );
};
