import React, { memo, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { resolveInlineCompletion } from './autocomplete/suggestions';
import type { SuggestionItem } from './autocomplete/types';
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
  popup: HTMLElement | null
): PopupLayout | null => {
  if (!container) return null;
  return resolvePopupLayout({
    containerRect: container.getBoundingClientRect(),
    popupHeight: popup?.offsetHeight || 240,
    viewportWidth: globalThis.innerWidth || 1024,
    viewportHeight: globalThis.innerHeight || 768,
  });
};

const resolveGhostCompletion = (
  inlineCompletion: string,
  isComposing: boolean,
  hasCollapsedCaretAtEnd: boolean
): string => {
  if (!inlineCompletion || isComposing || !hasCollapsedCaretAtEnd) return '';
  return inlineCompletion;
};

const isCaretCollapsedAtEnd = (input: HTMLInputElement): boolean => {
  const start = input.selectionStart;
  const end = input.selectionEnd;
  if (start === null || end === null) return true;
  return start === end && start === input.value.length;
};

const createResizeObserver = (callback: () => void): ResizeObserver | null => {
  if (globalThis.ResizeObserver === undefined) return null;
  return new globalThis.ResizeObserver(callback);
};

const observeResizeTargets = (
  observer: ResizeObserver | null,
  popup: HTMLElement | null,
  container: HTMLDivElement | null
): void => {
  if (!observer) return;
  if (popup) observer.observe(popup);
  if (container) observer.observe(container);
};

const useAdaptivePopupLayout = (
  showPopup: boolean,
  suggestionCount: number,
  containerRef: React.RefObject<HTMLDivElement>,
  popupRef: React.RefObject<HTMLUListElement>
): PopupLayout => {
  const [layout, setLayout] = useState<PopupLayout>({ placement: 'above', width: 420 });

  useEffect(() => {
    if (!showPopup) return;
    const updateLayout = () => {
      const nextLayout = measurePopupLayout(containerRef.current, popupRef.current);
      if (!nextLayout) return;
      setLayout(prev => (
        prev.placement === nextLayout.placement && prev.width === nextLayout.width ? prev : nextLayout
      ));
    };

    updateLayout();
    globalThis.addEventListener('resize', updateLayout);
    const observer = createResizeObserver(updateLayout);
    observeResizeTargets(observer, popupRef.current, containerRef.current);

    return () => {
      observer?.disconnect();
      globalThis.removeEventListener('resize', updateLayout);
    };
  }, [showPopup, suggestionCount, containerRef, popupRef]);

  return layout;
};

const useCenteredDropdownItem = (
  isDropdownOpen: boolean,
  selectedIndex: number,
  suggestionCount: number,
  popupRef: React.RefObject<HTMLUListElement>
): void => {
  useEffect(() => {
    if (isDropdownOpen && popupRef.current) {
      centerDropdownItem(popupRef.current, selectedIndex, suggestionCount);
    }
  }, [isDropdownOpen, selectedIndex, suggestionCount, popupRef]);
};

const getPopupPlacementClass = (placement: PopupLayout['placement']): string =>
  placement === 'above' ? 'bottom-full mb-1' : 'top-full mt-1';

const getPopupThemeClass = (isDark: boolean): string =>
  isDark ? 'bg-slate-900 border-slate-700 text-slate-200 divide-slate-800' : 'bg-white border-slate-200 text-slate-800 divide-slate-100';

const getHintThemeClass = (isDark: boolean): string =>
  isDark ? 'bg-slate-900 text-slate-500 border-slate-800' : 'bg-white text-slate-400 border-slate-100';

const getInputThemeClass = (isDark: boolean): string =>
  isDark ? 'text-slate-200 placeholder-slate-700' : 'text-slate-800 placeholder-slate-300';

const getGhostThemeClass = (isDark: boolean): string =>
  isDark ? 'text-slate-600' : 'text-slate-400';

const getFormThemeClass = (isDark: boolean): string =>
  isDark ? 'text-slate-300' : 'text-slate-700';

const getPromptThemeClass = (isDark: boolean): string =>
  isDark ? 'text-cyan-400' : 'text-cyan-600';

const getAutoscrollLabelClass = (isDark: boolean): string =>
  isDark ? 'text-slate-400' : 'text-slate-500';

const AUTO_SCROLL_CHECKBOX_CLASS = 'rounded border-slate-700 bg-slate-900 text-blue-500 focus:ring-0 focus:ring-offset-0 cursor-pointer';

interface TerminalAutocompletePopupProps {
  listboxId: string;
  popupRef: React.RefObject<HTMLUListElement>;
  popupLayout: PopupLayout;
  isDark: boolean;
  suggestions: SuggestionItem[];
  selectedIndex: number;
  selectedSubIndex: number;
  hasActiveSelection: boolean;
  onSelectSuggestion: (item: SuggestionItem, podName?: string) => void;
  onHoverIndex?: (index: number) => void;
  setHoveredAutocompletePodName: (value: string | null) => void;
}

const TerminalAutocompletePopup = ({
  listboxId,
  popupRef,
  popupLayout,
  isDark,
  suggestions,
  selectedIndex,
  selectedSubIndex,
  hasActiveSelection,
  onSelectSuggestion,
  onHoverIndex,
  setHoveredAutocompletePodName,
}: TerminalAutocompletePopupProps) => (
  <ul
    ref={popupRef}
    id={listboxId}
    aria-label="Command suggestions"
    data-testid="terminal-autocomplete-popup"
    onMouseLeave={() => setHoveredAutocompletePodName(null)}
    style={{ width: `${popupLayout.width}px` }}
    className={cn(
      'terminal-autocomplete-popup custom-scrollbar absolute left-4',
      getPopupPlacementClass(popupLayout.placement),
      getPopupThemeClass(isDark)
    )}
  >
    {suggestions.map((item, index) => (
      <AutocompleteItem
        key={`suggestion-${item.value}-${index}`}
        item={item}
        index={index}
        optionId={`${listboxId}-option-${index}`}
        isSelected={index === selectedIndex}
        isActiveSelection={hasActiveSelection}
        isDark={isDark}
        selectedSubIndex={selectedSubIndex}
        onSelectSuggestion={onSelectSuggestion}
        onHoverIndex={onHoverIndex}
      />
    ))}
    <li
      data-testid="terminal-autocomplete-hint"
      className={cn(
        'sticky bottom-0 px-3 py-1 text-[9px] border-t',
        getHintThemeClass(isDark)
      )}
    >
      Tab accept · ↑↓ navigate · Alt+←→ sub-item · Esc close
    </li>
  </ul>
);

interface TerminalCommandInputProps {
  inputRef?: React.RefObject<HTMLInputElement>;
  commandInput: string;
  inlineCompletion: string;
  isDark: boolean;
  isAwaitingAdminPassword: boolean;
  showPopup: boolean;
  listboxId: string;
  activeOptionId?: string;
  onInputChange: (val: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

const TerminalCommandInput = ({
  inputRef,
  commandInput,
  inlineCompletion,
  isDark,
  isAwaitingAdminPassword,
  showPopup,
  listboxId,
  activeOptionId,
  onInputChange,
  onKeyDown,
}: TerminalCommandInputProps) => {
  const [isComposing, setIsComposing] = useState(false);
  const [hasCollapsedCaretAtEnd, setHasCollapsedCaretAtEnd] = useState(true);
  const [inputScrollLeft, setInputScrollLeft] = useState(0);

  const syncInputState = (input: HTMLInputElement) => {
    setHasCollapsedCaretAtEnd(isCaretCollapsedAtEnd(input));
    setInputScrollLeft(input.scrollLeft || 0);
  };

  const ghostCompletion = resolveGhostCompletion(
    inlineCompletion,
    isComposing,
    hasCollapsedCaretAtEnd
  );
  const inputType = isAwaitingAdminPassword ? 'password' : 'text';
  const ariaLabel = isAwaitingAdminPassword ? 'Admin password' : 'Kube Console command input';
  const placeholder = isAwaitingAdminPassword
    ? 'Enter admin password (input hidden)...'
    : "Type kubectl command (e.g. 'help', 'kubectl get pods')...";

  return (
    <div className="relative flex-1 min-w-0 overflow-hidden">
      <input
        ref={inputRef}
        type={inputType}
        role="combobox"
        aria-label={ariaLabel}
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
        placeholder={placeholder}
        className={cn(
          'w-full bg-transparent outline-none border-none font-mono text-[11px] p-0 focus:ring-0',
          getInputThemeClass(isDark)
        )}
        data-testid="terminal-cli-input"
      />
      {ghostCompletion && (
        <span
          data-testid="terminal-inline-completion"
          aria-hidden="true"
          style={{ transform: `translateX(-${inputScrollLeft}px)` }}
          className={cn(
            'pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden whitespace-pre select-none font-mono text-[11px]',
            getGhostThemeClass(isDark)
          )}
        >
          <span className="invisible">{commandInput}</span>
          <span>{ghostCompletion}</span>
        </span>
      )}
    </div>
  );
};

export const TerminalCommandForm = memo(({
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
  const popupRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const showPopup = !isAwaitingAdminPassword && isDropdownOpen && suggestions.length > 0;
  const popupLayout = useAdaptivePopupLayout(showPopup, suggestions.length, containerRef, popupRef);
  useCenteredDropdownItem(isDropdownOpen, selectedIndex, suggestions.length, popupRef);

  let inlineCompletion = '';
  if (isDropdownOpen && !isAwaitingAdminPassword) {
    const activeSuggestionIndex = hasActiveSelection ? selectedIndex : undefined;
    inlineCompletion = resolveInlineCompletion(commandInput, suggestions, activeSuggestionIndex);
  }
  const activeOptionId = showPopup && selectedIndex >= 0 && suggestions[selectedIndex]
    ? `${listboxId}-option-${selectedIndex}`
    : undefined;

  return (
    <div ref={containerRef} className="flex items-center justify-between gap-4 w-full relative">
      {showPopup && (
        <TerminalAutocompletePopup
          listboxId={listboxId}
          popupRef={popupRef}
          popupLayout={popupLayout}
          isDark={isDark}
          suggestions={suggestions}
          selectedIndex={selectedIndex}
          selectedSubIndex={selectedSubIndex}
          hasActiveSelection={hasActiveSelection}
          onSelectSuggestion={onSelectSuggestion}
          onHoverIndex={onHoverIndex}
          setHoveredAutocompletePodName={setHoveredAutocompletePodName}
        />
      )}

      <form onSubmit={onSubmit} className={cn(
        'flex-1 flex items-center gap-2 select-text',
        getFormThemeClass(isDark)
      )}>
        <span className={cn('font-bold select-none', getPromptThemeClass(isDark))}>$</span>
        <TerminalCommandInput
          inputRef={inputRef}
          commandInput={commandInput}
          inlineCompletion={inlineCompletion}
          isDark={isDark}
          isAwaitingAdminPassword={isAwaitingAdminPassword}
          showPopup={showPopup}
          listboxId={listboxId}
          activeOptionId={activeOptionId}
          onInputChange={onInputChange}
          onKeyDown={onKeyDown}
        />
      </form>
      <label className={cn(
        'flex items-center gap-1.5 cursor-pointer text-[10px] uppercase font-bold select-none shrink-0 hover:opacity-80',
        getAutoscrollLabelClass(isDark)
      )}>
        <input
          type="checkbox"
          checked={isAutoscroll}
          onChange={(e) => onToggleAutoscroll(e.target.checked)}
          className={AUTO_SCROLL_CHECKBOX_CLASS}
          data-testid="autoscroll-checkbox-activity"
        />
        <span>Autoscroll</span>
      </label>
    </div>
  );
});
TerminalCommandForm.displayName = 'TerminalCommandForm';
