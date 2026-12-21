import React from 'react';
import type { SuggestionItem } from './autocomplete/types';

export interface HandleTerminalKeyDownOptions {
  e: React.KeyboardEvent<HTMLInputElement>;
  commandHistory: string[];
  historyIndex: number;
  setHistoryIndex: (idx: number) => void;
  setCommandInput: (val: string) => void;
  suggestions?: SuggestionItem[];
  selectedIndex?: number;
  setSelectedIndex?: (idx: number) => void;
  selectedSubIndex?: number;
  setSelectedSubIndex?: React.Dispatch<React.SetStateAction<number>>;
  isDropdownOpen?: boolean;
  setIsDropdownOpen?: (open: boolean) => void;
  setIsNavigatingHistory?: (navigating: boolean) => void;
  isAwaitingAdminPassword?: boolean;
  onFocusInput?: () => void;
  acceptSuggestionOnEnter?: boolean;
}

interface HandleTabKeyOptions {
  e: React.KeyboardEvent<HTMLInputElement>;
  isDropdownOpen: boolean;
  suggestions: SuggestionItem[];
  selectedIndex: number;
  selectedSubIndex: number;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
  setSelectedSubIndex: React.Dispatch<React.SetStateAction<number>>;
  setIsDropdownOpen: (open: boolean) => void;
  setCommandInput: (val: string) => void;
  onFocusInput?: () => void;
}

interface ApplySuggestionOptions {
  item: SuggestionItem;
  selectedSubIndex: number;
  setCommandInput: (val: string) => void;
  setIsDropdownOpen: (open: boolean) => void;
  onFocusInput?: () => void;
}

const applySuggestion = (opts: ApplySuggestionOptions) => {
  const { item, selectedSubIndex, setCommandInput, setIsDropdownOpen, onFocusInput } = opts;
  if (item.disabled) return;

  if (item.subItems && item.subItems.length > 0) {
    const podName = item.subItems[selectedSubIndex] || item.subItems[0];
    setCommandInput(`kubectl logs ${podName}`);
  } else {
    setCommandInput(item.value);
  }
  setIsDropdownOpen(false);
  onFocusInput?.();
};

const handleTabKey = (opts: HandleTabKeyOptions) => {
  const {
    suggestions,
    selectedIndex,
    selectedSubIndex,
    setCommandInput,
    setIsDropdownOpen,
    onFocusInput,
  } = opts;

  if (suggestions.length === 0) return;

  const activeIndex = Math.max(0, selectedIndex);
  const activeItem = suggestions[activeIndex] || suggestions.find(s => !s.disabled) || suggestions[0];

  if (activeItem) {
    applySuggestion({ item: activeItem, selectedSubIndex, setCommandInput, setIsDropdownOpen, onFocusInput });
  }
};

interface HandleDropdownKeysOptions {
  e: React.KeyboardEvent<HTMLInputElement>;
  suggestions: SuggestionItem[];
  selectedIndex: number;
  selectedSubIndex: number;
  setSelectedIndex: (idx: number) => void;
  setSelectedSubIndex: React.Dispatch<React.SetStateAction<number>>;
  setCommandInput: (val: string) => void;
  setIsDropdownOpen: (open: boolean) => void;
}

const getNextEnabledIndex = (items: SuggestionItem[], start: number, step: 1 | -1): number => {
  if (items.length === 0) return -1;

  const first = ((start + step) % items.length + items.length) % items.length;
  const candidateIndexes = Array.from(
    { length: items.length },
    (_, offset) => ((first + step * offset) % items.length + items.length) % items.length
  );

  for (const index of candidateIndexes) {
    if (!items[index]?.disabled) return index;
  }
  return -1;
};

interface HandleEnterKeyOptions {
  e: React.KeyboardEvent<HTMLInputElement>;
  suggestions: SuggestionItem[];
  selectedIndex: number;
  selectedSubIndex: number;
  isDropdownOpen: boolean;
  acceptSuggestionOnEnter: boolean;
  setCommandInput: (val: string) => void;
  setIsDropdownOpen: (open: boolean) => void;
  onFocusInput?: () => void;
}

const handleEnterKey = (opts: HandleEnterKeyOptions): boolean => {
  const {
    e,
    suggestions,
    selectedIndex,
    selectedSubIndex,
    isDropdownOpen,
    acceptSuggestionOnEnter,
    setCommandInput,
    setIsDropdownOpen,
    onFocusInput,
  } = opts;

  if (!isDropdownOpen || !acceptSuggestionOnEnter || suggestions.length === 0 || selectedIndex < 0) return false;

  const activeItem = suggestions[selectedIndex];
  if (!activeItem || activeItem.disabled) return false;

  e.preventDefault();
  applySuggestion({ item: activeItem, selectedSubIndex, setCommandInput, setIsDropdownOpen, onFocusInput });
  return true;
};

const handleDropdownKeys = (opts: HandleDropdownKeysOptions): boolean => {
  const {
    e,
    suggestions,
    selectedIndex,
    setSelectedIndex,
    setSelectedSubIndex,
    setIsDropdownOpen,
  } = opts;

  const activeIndex = Math.max(0, selectedIndex);
  const activeItem = suggestions[activeIndex];
  const subCount = activeItem?.subItems?.length || 0;

  if (e.altKey && e.key === 'ArrowLeft' && subCount > 0) {
    e.preventDefault();
    setSelectedSubIndex(prev => (prev <= 0 ? subCount - 1 : prev - 1));
    return true;
  }
  if (e.altKey && e.key === 'ArrowRight' && subCount > 0) {
    e.preventDefault();
    setSelectedSubIndex(prev => (prev >= subCount - 1 ? 0 : prev + 1));
    return true;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    const nextIdx = getNextEnabledIndex(suggestions, selectedIndex, -1);
    if (nextIdx !== -1) setSelectedIndex(nextIdx);
    setSelectedSubIndex(0);
    return true;
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    const nextIdx = getNextEnabledIndex(suggestions, selectedIndex, 1);
    if (nextIdx !== -1) setSelectedIndex(nextIdx);
    setSelectedSubIndex(0);
    return true;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    setIsDropdownOpen(false);
    return true;
  }
  return false;
};

const handleHistoryKeys = (opts: HandleTerminalKeyDownOptions) => {
  const { e, commandHistory, historyIndex, setHistoryIndex, setCommandInput, setIsDropdownOpen, setIsNavigatingHistory } = opts;
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (commandHistory.length === 0) return;
    setIsNavigatingHistory?.(true);
    setIsDropdownOpen?.(false);
    const nextIndex = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
    setHistoryIndex(nextIndex);
    setCommandInput(commandHistory[nextIndex]);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (historyIndex === -1) return;
    setIsNavigatingHistory?.(true);
    setIsDropdownOpen?.(false);
    if (historyIndex === commandHistory.length - 1) {
      setHistoryIndex(-1);
      setCommandInput('');
    } else {
      const nextIndex = historyIndex + 1;
      setHistoryIndex(nextIndex);
      setCommandInput(commandHistory[nextIndex]);
    }
  }
};

/**
 * Central keyboard handler for the terminal command input.
 *
 * Resolves keys in priority order: Enter may accept the highlighted suggestion
 * (when enabled), Tab applies the selected suggestion, arrow/Escape keys drive
 * the autocomplete dropdown, and unhandled Up/Down arrows navigate command history.
 * No key is processed while the terminal is awaiting an admin password, and
 * history navigation is skipped while the dropdown is open or the terminal is
 * awaiting an admin password.
 *
 * @param opts - Keyboard event plus the input value, suggestion state, and
 *   state setters needed to apply suggestions or navigate history.
 * @returns Nothing; all effects are applied through the provided setters.
 */
export const handleTerminalKeyDown = (opts: HandleTerminalKeyDownOptions) => {
  if (opts.isAwaitingAdminPassword) {
    return;
  }

  const {
    e,
    suggestions = [],
    selectedIndex = -1,
    setSelectedIndex = () => {},
    selectedSubIndex = 0,
    setSelectedSubIndex = () => {},
    setCommandInput,
    isDropdownOpen = false,
    setIsDropdownOpen = () => {},
    onFocusInput,
    acceptSuggestionOnEnter = false,
  } = opts;

  if (e.key === 'Enter' && handleEnterKey({
    e,
    suggestions,
    selectedIndex,
    selectedSubIndex,
    isDropdownOpen,
    acceptSuggestionOnEnter,
    setCommandInput,
    setIsDropdownOpen,
    onFocusInput,
  })) return;

  if (e.key === 'Tab' && isDropdownOpen && suggestions.length > 0) {
    e.preventDefault();
    handleTabKey({
      e,
      isDropdownOpen,
      suggestions,
      selectedIndex,
      selectedSubIndex,
      setSelectedIndex,
      setSelectedSubIndex,
      setCommandInput,
      setIsDropdownOpen,
      onFocusInput,
    });
    return;
  }

  if (isDropdownOpen && suggestions.length > 0) {
    const handled = handleDropdownKeys({
      e,
      suggestions,
      selectedIndex,
      selectedSubIndex,
      setSelectedIndex,
      setSelectedSubIndex,
      setCommandInput,
      setIsDropdownOpen,
    });
    if (handled) return;
  }

  handleHistoryKeys(opts);
};
