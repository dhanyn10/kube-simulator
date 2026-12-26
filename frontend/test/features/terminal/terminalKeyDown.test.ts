import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { handleTerminalKeyDown } from '@/features/terminal/terminalKeyDown';
import type { SuggestionItem } from '@/features/terminal/autocomplete/types';

const createKeyboardEvent = (key: string, shiftKey = false, altKey = false) => {
  const preventDefault = vi.fn();
  return {
    key,
    shiftKey,
    altKey,
    preventDefault,
  } as unknown as React.KeyboardEvent<HTMLInputElement>;
};

describe('terminalKeyDown', () => {
  const suggestionsWithSubItems: SuggestionItem[] = [
    {
      value: 'kubectl logs pod-alpha',
      label: 'kubectl logs',
      category: 'Subcommand',
      subItems: ['pod-alpha', 'pod-beta'],
    },
    {
      value: 'kubectl get pods',
      label: 'kubectl get pods',
      category: 'Command',
    },
  ];

  const suggestionsSimple: SuggestionItem[] = [
    { value: 'kubectl get pods', label: 'get pods', category: 'Command' },
    { value: 'kubectl get svc', label: 'get svc', category: 'Command' },
  ];

  it('leaves Tab untouched when no dropdown is open', () => {
    const e = createKeyboardEvent('Tab');
    handleTerminalKeyDown({
      event: e,
      commandHistory: [],
      historyIndex: -1,
      setHistoryIndex: vi.fn(),
      setCommandInput: vi.fn(),
    });
    expect(e.preventDefault).not.toHaveBeenCalled();
  });

  describe('Tab Key Handling', () => {
    it('returns early if suggestions is empty on Tab', () => {
      const e = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();
      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: [],
        isDropdownOpen: true,
      });
      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(setCommandInput).not.toHaveBeenCalled();
    });

    it('completes top suggestion on Tab key press', () => {
      const e = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();
      const setIsDropdownOpen = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: true,
        setIsDropdownOpen,
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setCommandInput).toHaveBeenCalledWith('kubectl get pods');
      expect(setIsDropdownOpen).toHaveBeenCalledWith(false);
    });

    it('completes selected suggestion on Tab key press when navigated', () => {
      const e = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();
      const setIsDropdownOpen = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsSimple,
        selectedIndex: 1,
        isDropdownOpen: true,
        setIsDropdownOpen,
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setCommandInput).toHaveBeenCalledWith('kubectl get svc');
      expect(setIsDropdownOpen).toHaveBeenCalledWith(false);
    });

    it('does not complete on Tab while the dropdown is closed', () => {
      const e = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: false,
      });

      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(setCommandInput).not.toHaveBeenCalled();
    });

    it('focuses the input after completing a Tab suggestion', () => {
      const e = createKeyboardEvent('Tab');
      const onFocusInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: true,
        onFocusInput,
      });

      expect(onFocusInput).toHaveBeenCalledTimes(1);
    });
  });

  describe('Dropdown Arrow & Enter Keys', () => {
    it('navigates left and right through subItems with Alt+ArrowLeft and Alt+ArrowRight', () => {
      const eLeft = createKeyboardEvent('ArrowLeft', false, true);
      let capturedSubSetter: any;
      const setSelectedSubIndex = vi.fn((fn) => {
        capturedSubSetter = fn;
      });

      handleTerminalKeyDown({
        event: eLeft,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        selectedSubIndex: 1,
        isDropdownOpen: true,
        setSelectedSubIndex,
      });

      expect(eLeft.preventDefault).toHaveBeenCalled();
      expect(capturedSubSetter(1)).toBe(0);

      const eRight = createKeyboardEvent('ArrowRight', false, true);
      handleTerminalKeyDown({
        event: eRight,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        selectedSubIndex: 0,
        isDropdownOpen: true,
        setSelectedSubIndex,
      });

      expect(eRight.preventDefault).toHaveBeenCalled();
      expect(capturedSubSetter(0)).toBe(1);
    });

    it('does not intercept plain ArrowLeft/ArrowRight so the cursor can move', () => {
      for (const key of ['ArrowLeft', 'ArrowRight']) {
        const e = createKeyboardEvent(key);
        handleTerminalKeyDown({
          event: e,
          commandHistory: [],
          historyIndex: -1,
          setHistoryIndex: vi.fn(),
          setCommandInput: vi.fn(),
          suggestions: suggestionsWithSubItems,
          selectedIndex: 0,
          selectedSubIndex: 0,
          isDropdownOpen: true,
          setSelectedSubIndex: vi.fn(),
        });
        expect(e.preventDefault).not.toHaveBeenCalled();
      }
    });

    it('navigates up and down through main suggestions with ArrowUp and ArrowDown', () => {
      const eUp = createKeyboardEvent('ArrowUp');
      const setSelectedIndex = vi.fn();
      const setSelectedSubIndex = vi.fn();

      handleTerminalKeyDown({
        event: eUp,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: true,
        setSelectedIndex,
        setSelectedSubIndex,
      });

      expect(eUp.preventDefault).toHaveBeenCalled();
      expect(setSelectedIndex).toHaveBeenCalledWith(1);

      const eDown = createKeyboardEvent('ArrowDown');
      handleTerminalKeyDown({
        event: eDown,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 1,
        isDropdownOpen: true,
        setSelectedIndex,
        setSelectedSubIndex,
      });

      expect(eDown.preventDefault).toHaveBeenCalled();
      expect(setSelectedIndex).toHaveBeenCalledWith(0);
    });

    it('skips disabled suggestions during arrow navigation', () => {
      const mixed: SuggestionItem[] = [
        { value: 'unavailable', label: 'unavailable', category: 'Command', disabled: true },
        { value: 'first', label: 'first', category: 'Command' },
        { value: 'second', label: 'second', category: 'Command' },
      ];
      const eDown = createKeyboardEvent('ArrowDown');
      const setSelectedIndexDown = vi.fn();

      handleTerminalKeyDown({
        event: eDown,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: mixed,
        selectedIndex: 0,
        isDropdownOpen: true,
        setSelectedIndex: setSelectedIndexDown,
        setSelectedSubIndex: vi.fn(),
      });

      expect(setSelectedIndexDown).toHaveBeenCalledWith(1);

      const eUp = createKeyboardEvent('ArrowUp');
      const setSelectedIndexUp = vi.fn();

      handleTerminalKeyDown({
        event: eUp,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: mixed,
        selectedIndex: 0,
        isDropdownOpen: true,
        setSelectedIndex: setSelectedIndexUp,
        setSelectedSubIndex: vi.fn(),
      });

      expect(setSelectedIndexUp).toHaveBeenCalledWith(2);
    });

    it('lets Enter pass through so the typed command can be submitted', () => {
      const e = createKeyboardEvent('Enter');
      const setCommandInput = vi.fn();
      const setIsDropdownOpen = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        selectedSubIndex: 1,
        isDropdownOpen: true,
        setIsDropdownOpen,
      });

      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(setCommandInput).not.toHaveBeenCalled();
      expect(setIsDropdownOpen).not.toHaveBeenCalled();
    });

    it('selects the focused suggestion on Enter', () => {
      const e = createKeyboardEvent('Enter');
      const setCommandInput = vi.fn();
      const setIsDropdownOpen = vi.fn();
      const onFocusInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsSimple,
        selectedIndex: 1,
        isDropdownOpen: true,
        setIsDropdownOpen,
        acceptSuggestionOnEnter: true,
        onFocusInput,
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setCommandInput).toHaveBeenCalledWith('kubectl get svc');
      expect(setIsDropdownOpen).toHaveBeenCalledWith(false);
      expect(onFocusInput).toHaveBeenCalledTimes(1);
    });

    it('selects the focused subItem on Enter', () => {
      const e = createKeyboardEvent('Enter');
      const setCommandInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        selectedSubIndex: 1,
        isDropdownOpen: true,
        acceptSuggestionOnEnter: true,
      });

      expect(setCommandInput).toHaveBeenCalledWith('kubectl logs pod-beta');
    });

    it('handles Tab key on suggestion with subItems', () => {
      const e = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();
      const setIsDropdownOpen = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        selectedSubIndex: 0,
        isDropdownOpen: true,
        setIsDropdownOpen,
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setCommandInput).toHaveBeenCalledWith('kubectl logs pod-alpha');
      expect(setIsDropdownOpen).toHaveBeenCalledWith(false);
    });

    it('ignores Enter when selectedIndex is negative', () => {
      const e = createKeyboardEvent('Enter');
      const setCommandInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsSimple,
        selectedIndex: -1,
        isDropdownOpen: true,
        acceptSuggestionOnEnter: true,
      });

      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(setCommandInput).not.toHaveBeenCalled();
    });

    it('handles Escape key to close dropdown', () => {
      const e = createKeyboardEvent('Escape');
      const setIsDropdownOpen = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: true,
        setIsDropdownOpen,
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setIsDropdownOpen).toHaveBeenCalledWith(false);
    });
  });

  describe('History Traversal Keys', () => {
    it('handles ArrowUp to navigate backward in history', () => {
      const e = createKeyboardEvent('ArrowUp');
      const setHistoryIndex = vi.fn();
      const setCommandInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: ['cmd1', 'cmd2', 'cmd3'],
        historyIndex: -1,
        setHistoryIndex,
        setCommandInput,
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setHistoryIndex).toHaveBeenCalledWith(2);
      expect(setCommandInput).toHaveBeenCalledWith('cmd3');
    });

    it('handles ArrowDown when navigating history forward and resetting at boundary', () => {
      const e = createKeyboardEvent('ArrowDown');
      const setHistoryIndex = vi.fn();
      const setCommandInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: ['cmd1', 'cmd2'],
        historyIndex: 0,
        setHistoryIndex,
        setCommandInput,
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setHistoryIndex).toHaveBeenCalledWith(1);
      expect(setCommandInput).toHaveBeenCalledWith('cmd2');

      // Boundary reset when historyIndex is at last item
      const eEnd = createKeyboardEvent('ArrowDown');
      const setHistoryIndexEnd = vi.fn();
      const setCommandInputEnd = vi.fn();

      handleTerminalKeyDown({
        event: eEnd,
        commandHistory: ['cmd1', 'cmd2'],
        historyIndex: 1,
        setHistoryIndex: setHistoryIndexEnd,
        setCommandInput: setCommandInputEnd,
      });

      expect(setHistoryIndexEnd).toHaveBeenCalledWith(-1);
      expect(setCommandInputEnd).toHaveBeenCalledWith('');
    });

    it('returns early on ArrowDown when historyIndex is -1', () => {
      const e = createKeyboardEvent('ArrowDown');
      const setHistoryIndex = vi.fn();
      const setCommandInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: ['cmd1'],
        historyIndex: -1,
        setHistoryIndex,
        setCommandInput,
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setHistoryIndex).not.toHaveBeenCalled();
      expect(setCommandInput).not.toHaveBeenCalled();
    });

    it('returns early on ArrowUp when commandHistory is empty', () => {
      const e = createKeyboardEvent('ArrowUp');
      const setHistoryIndex = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex,
        setCommandInput: vi.fn(),
      });

      expect(e.preventDefault).toHaveBeenCalled();
      expect(setHistoryIndex).not.toHaveBeenCalled();
    });

    it('navigates history with existing historyIndex > 0 and boundary 0 on ArrowUp', () => {
      const e1 = createKeyboardEvent('ArrowUp');
      const setHistoryIndex1 = vi.fn();
      const setCommandInput1 = vi.fn();
      const setIsNavigatingHistory = vi.fn();
      const setIsDropdownOpen = vi.fn();

      handleTerminalKeyDown({
        event: e1,
        commandHistory: ['cmd0', 'cmd1', 'cmd2'],
        historyIndex: 2,
        setHistoryIndex: setHistoryIndex1,
        setCommandInput: setCommandInput1,
        setIsNavigatingHistory,
        setIsDropdownOpen,
      });

      expect(setIsNavigatingHistory).toHaveBeenCalledWith(true);
      expect(setIsDropdownOpen).toHaveBeenCalledWith(false);
      expect(setHistoryIndex1).toHaveBeenCalledWith(1);
      expect(setCommandInput1).toHaveBeenCalledWith('cmd1');

      // historyIndex 0 clamped to 0
      const e2 = createKeyboardEvent('ArrowUp');
      const setHistoryIndex2 = vi.fn();
      const setCommandInput2 = vi.fn();

      handleTerminalKeyDown({
        event: e2,
        commandHistory: ['cmd0', 'cmd1'],
        historyIndex: 0,
        setHistoryIndex: setHistoryIndex2,
        setCommandInput: setCommandInput2,
      });

      expect(setHistoryIndex2).toHaveBeenCalledWith(0);
      expect(setCommandInput2).toHaveBeenCalledWith('cmd0');
    });

    it('calls setIsNavigatingHistory and setIsDropdownOpen on ArrowDown when historyIndex >= 0', () => {
      const e = createKeyboardEvent('ArrowDown');
      const setHistoryIndex = vi.fn();
      const setCommandInput = vi.fn();
      const setIsNavigatingHistory = vi.fn();
      const setIsDropdownOpen = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: ['cmd0', 'cmd1'],
        historyIndex: 0,
        setHistoryIndex,
        setCommandInput,
        setIsNavigatingHistory,
        setIsDropdownOpen,
      });

      expect(setIsNavigatingHistory).toHaveBeenCalledWith(true);
      expect(setIsDropdownOpen).toHaveBeenCalledWith(false);
      expect(setHistoryIndex).toHaveBeenCalledWith(1);
    });

    it('ignores non-navigation keys in handleHistoryKeys', () => {
      const e = createKeyboardEvent('KeyA');
      const setHistoryIndex = vi.fn();
      const setCommandInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: ['cmd0'],
        historyIndex: 0,
        setHistoryIndex,
        setCommandInput,
      });

      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(setHistoryIndex).not.toHaveBeenCalled();
    });
  });

  describe('Additional Dropdown and Tab Fallback Branches', () => {
    it('handles Tab when selectedIndex is out of range and falls back to first non-disabled item', () => {
      const e = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();
      const mixedSuggestions: SuggestionItem[] = [
        { value: 'disabled-cmd', label: 'disabled', category: 'Command', disabled: true },
        { value: 'active-cmd', label: 'active', category: 'Command' },
      ];

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: mixedSuggestions,
        selectedIndex: 99, // out of range
        isDropdownOpen: true,
      });

      expect(setCommandInput).toHaveBeenCalledWith('active-cmd');
    });

    it('handles Tab when all suggestions are disabled (falls back to suggestions[0] without setting command)', () => {
      const e = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();
      const allDisabled: SuggestionItem[] = [
        { value: 'disabled-1', label: 'd1', category: 'Command', disabled: true },
      ];

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: allDisabled,
        selectedIndex: 99,
        isDropdownOpen: true,
      });

      expect(setCommandInput).not.toHaveBeenCalled();
    });

    it('handles Tab with subItems when selectedSubIndex is out of bounds', () => {
      const e = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        selectedSubIndex: 99,
        isDropdownOpen: true,
      });

      expect(setCommandInput).toHaveBeenCalledWith('kubectl logs pod-alpha');
    });

    it('passes Enter through even when the selected suggestion is disabled', () => {
      const e = createKeyboardEvent('Enter');
      const setCommandInput = vi.fn();
      const disabledSuggestion: SuggestionItem[] = [
        { value: 'disabled-cmd', label: 'disabled', category: 'Command', disabled: true },
      ];

      handleTerminalKeyDown({
        event: e,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: disabledSuggestion,
        selectedIndex: 0,
        isDropdownOpen: true,
        acceptSuggestionOnEnter: true,
      });

      expect(e.preventDefault).not.toHaveBeenCalled();
      expect(setCommandInput).not.toHaveBeenCalled();
    });

    it('covers boundary wraps for ArrowLeft, ArrowRight, ArrowUp, ArrowDown and unhandled dropdown keys', () => {
      // Alt+ArrowLeft wrap when prev <= 0 -> subCount - 1
      const eLeft = createKeyboardEvent('ArrowLeft', false, true);
      let subSetterFn: any;
      handleTerminalKeyDown({
        event: eLeft,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        selectedSubIndex: 0,
        isDropdownOpen: true,
        setSelectedSubIndex: vi.fn((fn) => { subSetterFn = fn; }),
      });
      expect(subSetterFn(0)).toBe(1); // wraps to subCount - 1

      // Alt+ArrowRight wrap when prev >= subCount - 1 -> 0
      const eRight = createKeyboardEvent('ArrowRight', false, true);
      handleTerminalKeyDown({
        event: eRight,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        selectedSubIndex: 1,
        isDropdownOpen: true,
        setSelectedSubIndex: vi.fn((fn) => { subSetterFn = fn; }),
      });
      expect(subSetterFn(1)).toBe(0); // wraps to 0

      // ArrowUp decrement when selectedIndex > 0
      const eUp = createKeyboardEvent('ArrowUp');
      const setSelectedIndexUp = vi.fn();
      handleTerminalKeyDown({
        event: eUp,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 1,
        isDropdownOpen: true,
        setSelectedIndex: setSelectedIndexUp,
        setSelectedSubIndex: vi.fn(),
      });
      expect(setSelectedIndexUp).toHaveBeenCalledWith(0);

      // ArrowDown increment when selectedIndex < length - 1
      const eDown = createKeyboardEvent('ArrowDown');
      const setSelectedIndexDown = vi.fn();
      handleTerminalKeyDown({
        event: eDown,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: true,
        setSelectedIndex: setSelectedIndexDown,
        setSelectedSubIndex: vi.fn(),
      });
      expect(setSelectedIndexDown).toHaveBeenCalledWith(1);

      // Unhandled key in dropdown passes through to handleHistoryKeys
      const eUnhandled = createKeyboardEvent('KeyX');
      const setHistoryIndexUnhandled = vi.fn();
      handleTerminalKeyDown({
        event: eUnhandled,
        commandHistory: ['cmd1'],
        historyIndex: -1,
        setHistoryIndex: setHistoryIndexUnhandled,
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: true,
      });
      expect(eUnhandled.preventDefault).not.toHaveBeenCalled();
    });

    it('covers default callbacks fallbacks when optional setters are omitted', () => {
      // ArrowUp in dropdown without setters
      const eUp = createKeyboardEvent('ArrowUp');
      handleTerminalKeyDown({
        event: eUp,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: true,
      });
      expect(eUp.preventDefault).toHaveBeenCalled();

      // Alt+ArrowLeft in dropdown without setSelectedSubIndex
      const eLeft = createKeyboardEvent('ArrowLeft', false, true);
      handleTerminalKeyDown({
        event: eLeft,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsWithSubItems,
        selectedIndex: 0,
        isDropdownOpen: true,
      });
      expect(eLeft.preventDefault).toHaveBeenCalled();

      // Escape in dropdown without setIsDropdownOpen
      const eEsc = createKeyboardEvent('Escape');
      handleTerminalKeyDown({
        event: eEsc,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput: vi.fn(),
        suggestions: suggestionsSimple,
        selectedIndex: 0,
        isDropdownOpen: true,
      });
      expect(eEsc.preventDefault).toHaveBeenCalled();
    });

    it('returns early on all keydowns when isAwaitingAdminPassword is true to protect password field', () => {
      const eTab = createKeyboardEvent('Tab');
      const setCommandInput = vi.fn();
      handleTerminalKeyDown({
        event: eTab,
        commandHistory: ['kubectl get pods'],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        suggestions: suggestionsSimple,
        isAwaitingAdminPassword: true,
      });
      expect(eTab.preventDefault).not.toHaveBeenCalled();
      expect(setCommandInput).not.toHaveBeenCalled();

      const eUp = createKeyboardEvent('ArrowUp');
      handleTerminalKeyDown({
        event: eUp,
        commandHistory: ['kubectl get pods'],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        setCommandInput,
        isAwaitingAdminPassword: true,
      });
      expect(eUp.preventDefault).not.toHaveBeenCalled();
      expect(setCommandInput).not.toHaveBeenCalled();
    });
  });
});
