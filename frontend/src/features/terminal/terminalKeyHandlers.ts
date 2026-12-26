import React from 'react';
import type { SuggestionItem } from './autocomplete/types';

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

interface HandleTabKeyOptions {
  event: React.KeyboardEvent<HTMLInputElement>;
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

export const handleTabKey = (opts: HandleTabKeyOptions) => {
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
  event: React.KeyboardEvent<HTMLInputElement>;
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
  event: React.KeyboardEvent<HTMLInputElement>;
  suggestions: SuggestionItem[];
  selectedIndex: number;
  selectedSubIndex: number;
  isDropdownOpen: boolean;
  acceptSuggestionOnEnter: boolean;
  setCommandInput: (val: string) => void;
  setIsDropdownOpen: (open: boolean) => void;
  onFocusInput?: () => void;
}

export const handleEnterKey = (opts: HandleEnterKeyOptions): boolean => {
  const {
    event,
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

  event.preventDefault();
  applySuggestion({ item: activeItem, selectedSubIndex, setCommandInput, setIsDropdownOpen, onFocusInput });
  return true;
};

export const handleDropdownKeys = (opts: HandleDropdownKeysOptions): boolean => {
  const {
    event,
    suggestions,
    selectedIndex,
    setSelectedIndex,
    setSelectedSubIndex,
    setIsDropdownOpen,
  } = opts;

  const activeIndex = Math.max(0, selectedIndex);
  const activeItem = suggestions[activeIndex];
  const subCount = activeItem?.subItems?.length || 0;

  if (event.altKey && event.key === 'ArrowLeft' && subCount > 0) {
    event.preventDefault();
    setSelectedSubIndex(prev => (prev <= 0 ? subCount - 1 : prev - 1));
    return true;
  }
  if (event.altKey && event.key === 'ArrowRight' && subCount > 0) {
    event.preventDefault();
    setSelectedSubIndex(prev => (prev >= subCount - 1 ? 0 : prev + 1));
    return true;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    const nextIdx = getNextEnabledIndex(suggestions, selectedIndex, -1);
    if (nextIdx !== -1) setSelectedIndex(nextIdx);
    setSelectedSubIndex(0);
    return true;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    const nextIdx = getNextEnabledIndex(suggestions, selectedIndex, 1);
    if (nextIdx !== -1) setSelectedIndex(nextIdx);
    setSelectedSubIndex(0);
    return true;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    setIsDropdownOpen(false);
    return true;
  }
  return false;
};

interface HandleHistoryKeysOptions {
  event: React.KeyboardEvent<HTMLInputElement>;
  commandHistory: string[];
  historyIndex: number;
  setHistoryIndex: (idx: number) => void;
  setCommandInput: (val: string) => void;
  setIsDropdownOpen?: (open: boolean) => void;
  setIsNavigatingHistory?: (navigating: boolean) => void;
}

export const handleHistoryKeys = (opts: HandleHistoryKeysOptions) => {
  const { event, commandHistory, historyIndex, setHistoryIndex, setCommandInput, setIsDropdownOpen, setIsNavigatingHistory } = opts;
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    if (commandHistory.length === 0) return;
    setIsNavigatingHistory?.(true);
    setIsDropdownOpen?.(false);
    const nextIndex = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
    setHistoryIndex(nextIndex);
    setCommandInput(commandHistory[nextIndex]);
  } else if (event.key === 'ArrowDown') {
    event.preventDefault();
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
