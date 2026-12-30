import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import {
  handleDropdownKeys,
  handleTabKey,
} from '@/features/terminal/terminalKeyHandlers';
import type { SuggestionItem } from '@/features/terminal/autocomplete/types';

const createKeyboardEvent = (key: string, altKey = false) => {
  const preventDefault = vi.fn();
  return {
    key,
    altKey,
    preventDefault,
  } as unknown as React.KeyboardEvent<HTMLInputElement>;
};

const disabledSuggestion: SuggestionItem = {
  value: 'disabled',
  label: 'disabled',
  category: 'Command',
  disabled: true,
};

describe('terminalKeyHandlers edge coverage', () => {
  it('returns early on Tab when there are no suggestions', () => {
    const setCommandInput = vi.fn();
    const setIsDropdownOpen = vi.fn();
    handleTabKey({
      event: createKeyboardEvent('Tab'),
      isDropdownOpen: true,
      suggestions: [],
      selectedIndex: 0,
      selectedSubIndex: 0,
      setSelectedIndex: vi.fn(),
      setSelectedSubIndex: vi.fn(),
      setIsDropdownOpen,
      setCommandInput,
    });

    expect(setCommandInput).not.toHaveBeenCalled();
    expect(setIsDropdownOpen).not.toHaveBeenCalled();
  });

  it('does not change selection when arrow navigation finds no enabled suggestion', () => {
    const emptyEvent = createKeyboardEvent('ArrowUp');
    const setSelectedIndex = vi.fn();
    const setSelectedSubIndex = vi.fn();
    const baseOptions = {
      suggestions: [] as SuggestionItem[],
      selectedIndex: 0,
      setSelectedIndex,
      setSelectedSubIndex,
      setCommandInput: vi.fn(),
      setIsDropdownOpen: vi.fn(),
    };

    expect(handleDropdownKeys({ ...baseOptions, event: emptyEvent })).toBe(true);
    expect(emptyEvent.preventDefault).toHaveBeenCalled();
    expect(setSelectedIndex).not.toHaveBeenCalled();
    expect(setSelectedSubIndex).toHaveBeenCalledWith(0);

    const allDisabledEvent = createKeyboardEvent('ArrowDown');
    const disabledSetSelectedIndex = vi.fn();
    expect(
      handleDropdownKeys({
        ...baseOptions,
        event: allDisabledEvent,
        suggestions: [disabledSuggestion],
        setSelectedIndex: disabledSetSelectedIndex,
      })
    ).toBe(true);
    expect(disabledSetSelectedIndex).not.toHaveBeenCalled();
  });
});
