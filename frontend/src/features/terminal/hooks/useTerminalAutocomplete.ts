import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import type { Node as FlowNode } from '@xyflow/react';
import { getAutocompleteSuggestions, getAutocompleteNodesSignature } from '../autocomplete/suggestions';
import type { SuggestionItem } from '../autocomplete/types';
import { handleTerminalKeyDown } from '../terminalKeyDown';

const EMPTY_SUGGESTIONS: SuggestionItem[] = [];

interface UseTerminalAutocompleteOptions {
  commandInput: string;
  setCommandInput: (value: string) => void;
  commandHistory: string[];
  historyIndex: number;
  setHistoryIndex: (index: number) => void;
  processCommandSubmit: (
    commandInput: string,
    setDropdownOpen: (open: boolean) => void,
    setIsNavigatingHistory: (navigating: boolean) => void
  ) => void;
  nodes: FlowNode[];
  isAdminAuthenticated: boolean;
  isAwaitingAdminPassword: boolean;
}

/**
 * Owns the terminal autocomplete dropdown state, keyboard navigation and form submit wiring.
 */
export const useTerminalAutocomplete = ({
  commandInput,
  setCommandInput,
  commandHistory,
  historyIndex,
  setHistoryIndex,
  processCommandSubmit,
  nodes,
  isAdminAuthenticated,
  isAwaitingAdminPassword,
}: UseTerminalAutocompleteOptions) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedSubIndex, setSelectedSubIndex] = useState(0);
  const [hasSuggestionFocus, setHasSuggestionFocus] = useState(false);
  const suppressAutocompleteRef = useRef(false);
  const commandInputRef = useRef<HTMLInputElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  /** Marks a suggestion as actively focused by keyboard navigation. */
  const focusSuggestion = useCallback((index: number) => {
    setSelectedIndex(index);
    setHasSuggestionFocus(true);
  }, []);

  /** Previews a hovered suggestion without arming Enter acceptance. */
  const hoverSuggestion = useCallback((index: number) => {
    setSelectedIndex(index);
    setHasSuggestionFocus(false);
  }, []);

  const autocompleteNodesSignature = useMemo(
    () => getAutocompleteNodesSignature(nodes),
    [nodes]
  );

  const suggestions = useMemo(() => {
    if (!commandInput.trim()) return EMPTY_SUGGESTIONS;
    return getAutocompleteSuggestions(commandInput, nodes, isAdminAuthenticated, isAwaitingAdminPassword);
  }, [commandInput, autocompleteNodesSignature, isAdminAuthenticated, isAwaitingAdminPassword]);

  useEffect(() => {
    if (suppressAutocompleteRef.current) {
      setIsDropdownOpen(false);
      return;
    }
    if (commandInput.trim().length > 0 && suggestions.length > 0) {
      setIsDropdownOpen(true);
    } else {
      setIsDropdownOpen(false);
      setSelectedIndex(0);
      setSelectedSubIndex(0);
      setHasSuggestionFocus(false);
    }
  }, [commandInput, suggestions]);

  /** Handles raw text input changes and unsuppresses autocomplete menus. */
  const handleInputChange = useCallback((val: string) => {
    suppressAutocompleteRef.current = false;
    setHasSuggestionFocus(false);
    setSelectedIndex(0);
    setSelectedSubIndex(0);
    setCommandInput(val);
  }, [setCommandInput]);

  /** Sets whether history traversal is active to suppress autocomplete dropdown. */
  const setIsNavigatingHistory = useCallback((navigating: boolean) => {
    suppressAutocompleteRef.current = navigating;
    if (navigating) setHasSuggestionFocus(false);
  }, []);

  /** Returns keyboard focus to the CLI input after a suggestion is applied. */
  const focusCommandInput = useCallback(() => {
    commandInputRef.current?.focus();
  }, []);

  /** Applies a selected autocomplete suggestion to the CLI command input. */
  const handleSelectSuggestion = useCallback((item: SuggestionItem, podName?: string) => {
    suppressAutocompleteRef.current = true;
    if (podName) {
      setCommandInput(`kubectl logs ${podName}`);
    } else if (item.subItems && item.subItems.length > 0) {
      const selectedPod = item.subItems[selectedSubIndex] || item.subItems[0];
      setCommandInput(`kubectl logs ${selectedPod}`);
    } else {
      setCommandInput(item.value);
    }
    setIsDropdownOpen(false);
    setHasSuggestionFocus(false);
    focusCommandInput();
  }, [focusCommandInput, selectedSubIndex, setCommandInput]);

  /** Custom state setter for autocomplete dropdown visibility. */
  const setDropdownOpenCustom = useCallback((open: boolean) => {
    if (!open) {
      suppressAutocompleteRef.current = true;
      setHasSuggestionFocus(false);
    }
    setIsDropdownOpen(open);
  }, []);

  // Click outside listener to dismiss autocomplete dropdown when clicking outside terminal input area
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (footerRef.current && !footerRef.current.contains(event.target as Node)) {
        setDropdownOpenCustom(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isDropdownOpen, setDropdownOpenCustom]);

  /** Handles keydown keyboard events for navigation, autocomplete cycling, and history traversal. */
  const handleKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
    handleTerminalKeyDown({
      event,
      commandHistory,
      historyIndex,
      setHistoryIndex,
      setCommandInput,
      suggestions,
      selectedIndex,
      setSelectedIndex: focusSuggestion,
      selectedSubIndex,
      setSelectedSubIndex,
      isDropdownOpen,
      setIsDropdownOpen: setDropdownOpenCustom,
      setIsNavigatingHistory,
      isAwaitingAdminPassword,
      onFocusInput: focusCommandInput,
      acceptSuggestionOnEnter: hasSuggestionFocus,
    });
  }, [
    commandHistory,
    historyIndex,
    setHistoryIndex,
    setCommandInput,
    suggestions,
    selectedIndex,
    focusSuggestion,
    selectedSubIndex,
    setSelectedSubIndex,
    isDropdownOpen,
    setDropdownOpenCustom,
    setIsNavigatingHistory,
    isAwaitingAdminPassword,
    focusCommandInput,
    hasSuggestionFocus,
  ]);

  /** Handles terminal form submission on Enter key or button press. */
  const handleCommandSubmit = useCallback((event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSuggestionFocus(false);
    processCommandSubmit(commandInput, setDropdownOpenCustom, setIsNavigatingHistory);
  }, [commandInput, processCommandSubmit, setDropdownOpenCustom, setIsNavigatingHistory]);

  return {
    suggestions,
    isDropdownOpen,
    selectedIndex,
    selectedSubIndex,
    hasSuggestionFocus,
    commandInputRef,
    footerRef,
    handleInputChange,
    handleKeyDown,
    handleSelectSuggestion,
    handleCommandSubmit,
    hoverSuggestion,
  };
};
