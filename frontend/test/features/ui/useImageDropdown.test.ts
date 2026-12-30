import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useImageDropdown } from '@/features/ui/useImageDropdown';
import { useFlowStore } from '@/store';

describe('useImageDropdown', () => {
  beforeEach(() => {
    useFlowStore.setState({
      customImages: ['my-custom-image:latest'],
    });
  });

  it('manages state and selects image options', () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useImageDropdown({ value: '', onChange }));

    expect(result.current.isOpen).toBe(false);

    act(() => {
      result.current.setIsOpen(true);
      result.current.setSearch('nginx');
    });

    expect(result.current.filteredOptions.dockerHub.some((i) => i.name.includes('nginx'))).toBe(true);

    act(() => {
      result.current.handleSelectOption('nginx:alpine');
    });

    expect(onChange).toHaveBeenCalledWith('nginx:alpine');
    expect(result.current.isOpen).toBe(false);
    expect(result.current.search).toBe('');
  });

  it('registers custom images and triggers selection, returning early when search is empty', () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useImageDropdown({ value: '', onChange }));

    // Test calling handleUseCustomImage when search is empty or whitespace
    act(() => {
      result.current.setSearch('   ');
      result.current.handleUseCustomImage();
    });
    expect(onChange).not.toHaveBeenCalled();

    // Test calling handleUseCustomImage with valid search string
    act(() => {
      result.current.setSearch('custom-repo/image:v1');
    });

    act(() => {
      result.current.handleUseCustomImage();
    });

    expect(useFlowStore.getState().customImages).toContain('custom-repo/image:v1');
    expect(onChange).toHaveBeenCalledWith('custom-repo/image:v1');
  });

  it('focuses the search input shortly after opening when the input ref is attached', () => {
    vi.useFakeTimers();
    const input = document.createElement('input');
    document.body.appendChild(input);
    try {
      const { result } = renderHook(() => useImageDropdown({ value: '', onChange: vi.fn() }));
      result.current.inputRef.current = input;

      act(() => {
        result.current.setIsOpen(true);
      });
      act(() => {
        vi.advanceTimersByTime(50);
      });

      expect(document.activeElement).toBe(input);
    } finally {
      document.body.removeChild(input);
      vi.useRealTimers();
    }
  });
});
