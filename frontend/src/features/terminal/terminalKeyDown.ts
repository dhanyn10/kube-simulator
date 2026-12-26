import React from 'react';
import type { SuggestionItem } from './autocomplete/types';
import {
  handleEnterKey,
  handleTabKey,
  handleDropdownKeys,
  handleHistoryKeys,
} from './terminalKeyHandlers';

export interface HandleTerminalKeyDownOptions {
  event: React.KeyboardEvent<HTMLInputElement>;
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
    event,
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

  if (event.key === 'Enter' && handleEnterKey({
    event,
    suggestions,
    selectedIndex,
    selectedSubIndex,
    isDropdownOpen,
    acceptSuggestionOnEnter,
    setCommandInput,
    setIsDropdownOpen,
    onFocusInput,
  })) return;

  if (event.key === 'Tab' && isDropdownOpen && suggestions.length > 0) {
    event.preventDefault();
    handleTabKey({
      event,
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
      event,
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
