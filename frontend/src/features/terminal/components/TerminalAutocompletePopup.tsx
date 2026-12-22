import React from 'react';
import { classNames } from '@/lib/utils';
import type { PopupLayout } from '@/features/ui/autocompleteUtils';
import type { SuggestionItem } from '../autocomplete/types';
import { AutocompleteItem } from '../AutocompleteItem';

const getPopupPlacementClass = (placement: PopupLayout['placement']): string =>
  placement === 'above' ? 'bottom-full mb-1' : 'top-full mt-1';

const getPopupThemeClass = (isDark: boolean): string =>
  isDark ? 'bg-slate-900 border-slate-700 text-slate-200 divide-slate-800' : 'bg-white border-slate-200 text-slate-800 divide-slate-100';

const getHintThemeClass = (isDark: boolean): string =>
  isDark ? 'bg-slate-900 text-slate-500 border-slate-800' : 'bg-white text-slate-400 border-slate-100';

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

export const TerminalAutocompletePopup = ({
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
    className={classNames(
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
      className={classNames(
        'sticky bottom-0 px-3 py-1 text-[9px] border-t',
        getHintThemeClass(isDark)
      )}
    >
      Tab accept · ↑↓ navigate · Alt+←→ sub-item · Esc close
    </li>
  </ul>
);
