import React, { memo, useId, useRef } from 'react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { resolveInlineCompletion } from './autocomplete/suggestions';
import type { SuggestionItem } from './autocomplete/types';
import { useAdaptivePopupLayout, useCenteredDropdownItem } from './hooks/useAdaptivePopupLayout';
import { TerminalAutocompletePopup } from './components/TerminalAutocompletePopup';
import { TerminalCommandInput } from './components/TerminalCommandInput';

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

const getFormThemeClass = (isDark: boolean): string =>
  isDark ? 'text-slate-300' : 'text-slate-700';

const getPromptThemeClass = (isDark: boolean): string =>
  isDark ? 'text-cyan-400' : 'text-cyan-600';

const getAutoscrollLabelClass = (isDark: boolean): string =>
  isDark ? 'text-slate-400' : 'text-slate-500';

const AUTO_SCROLL_CHECKBOX_CLASS = 'rounded border-slate-700 bg-slate-900 text-blue-500 focus:ring-0 focus:ring-offset-0 cursor-pointer';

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

      <form onSubmit={onSubmit} className={classNames(
        'flex-1 flex items-center gap-2 select-text',
        getFormThemeClass(isDark)
      )}>
        <span className={classNames('font-bold select-none', getPromptThemeClass(isDark))}>$</span>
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
      <label className={classNames(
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
