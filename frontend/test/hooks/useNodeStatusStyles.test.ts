import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useNodeStatus, useNodeContainerStyles, getRoleDragClasses, getNodeBorderColorHex } from '@/hooks/useNodeStatusStyles';

describe('useNodeStatus', () => {
  it('getNodeBorderColorHex resolves status or color hex fallback', () => {
    expect(getNodeBorderColorHex(false, false, true)).toBe('#dc2626');
    expect(getNodeBorderColorHex(true, false, false)).toBe('#ef4444');
    expect(getNodeBorderColorHex(false, true, false)).toBe('#10b981');
    expect(getNodeBorderColorHex(false, false, false, 'blue')).toBe('#3b82f6');
    expect(getNodeBorderColorHex(false, false, false, 'rose')).toBe('#f43f5e');
    expect(getNodeBorderColorHex(false, false, false, 'unmapped-color')).toBe('#10b981');
    expect(getNodeBorderColorHex(false, false, false)).toBe('#10b981');
  });

  it('identifies ready status for pods', () => {
    const data = { type: 'Pod', status: 'ready' } as any;
    const { result } = renderHook(() => useNodeStatus(data, undefined, 'cyan', 'dark'));

    expect(result.current.isReady).toBe(true);
    expect(result.current.isPending).toBe(false);
    expect(result.current.statusTextColor).toBe('text-emerald-500');
  });

  it('identifies pending status for pods', () => {
    const data = { type: 'Pod', status: 'pending' } as any;
    const { result } = renderHook(() => useNodeStatus(data, undefined, 'cyan', 'dark'));

    expect(result.current.isPending).toBe(true);
    expect(result.current.statusTextColor).toBe('text-red-500');
  });

  it('identifies crashing status', () => {
    const data = { type: 'Pod', status: 'crashing' } as any;
    const { result } = renderHook(() => useNodeStatus(data, undefined, 'cyan', 'dark'));

    expect(result.current.isCrashing).toBe(true);
    expect(result.current.statusDotColor).toContain('animate-ping');
  });

  it('uses default colors for normal nodes in light vs dark mode and icon vs text mode', () => {
    const data = { type: 'Service' } as any;
    const { result: lightResult } = renderHook(() => useNodeStatus(data, undefined, 'amber', 'light'));

    expect(lightResult.current.statusIconColor).toBe('text-amber-500');
    expect(lightResult.current.statusTextColor).toBe('text-amber-600');

    const { result: darkResult } = renderHook(() => useNodeStatus(data, undefined, 'amber', 'dark'));
    expect(darkResult.current.statusIconColor).toBe('text-amber-400');
    expect(darkResult.current.statusTextColor).toBe('text-amber-400');
  });
});

describe('useNodeContainerStyles', () => {
  it('returns base classes for light mode', () => {
    const { result } = renderHook(() => useNodeContainerStyles({
      selected: false,
      isReady: false,
      isPending: false,
      isCrashing: false,
      color: 'blue',
      colorMode: 'light'
    }));
    expect(result.current.containerClasses).toContain('bg-white');
    expect(result.current.containerClasses).toContain('border-slate-200');
  });

  it('returns selection classes when selected in dark vs light modes', () => {
    const { result: darkResult } = renderHook(() => useNodeContainerStyles({
      selected: true,
      isReady: false,
      isPending: false,
      isCrashing: false,
      color: 'blue',
      colorMode: 'dark'
    }));
    expect(darkResult.current.containerClasses).toContain('border-blue-400');
    expect(darkResult.current.containerClasses).toContain('ring-blue-400/20');

    const { result: lightResult } = renderHook(() => useNodeContainerStyles({
      selected: true,
      isReady: false,
      isPending: false,
      isCrashing: false,
      color: 'blue',
      colorMode: 'light'
    }));
    expect(lightResult.current.containerClasses).toContain('border-blue-500');
    expect(lightResult.current.containerClasses).toContain('shadow-lg');
  });

  it('returns readyClasses for isReady in dark and light modes and handles autocompleteHovered mode', () => {
    const { result: darkReady } = renderHook(() => useNodeContainerStyles({
      selected: false,
      isReady: true,
      isPending: false,
      isCrashing: false,
      color: 'emerald',
      colorMode: 'dark',
    }));
    expect(darkReady.current.containerClasses).toContain('border-emerald-500/50');

    const { result: lightReady } = renderHook(() => useNodeContainerStyles({
      selected: false,
      isReady: true,
      isPending: false,
      isCrashing: false,
      color: 'emerald',
      colorMode: 'light',
    }));
    expect(lightReady.current.containerClasses).toContain('border-emerald-500/30');

    const { result: autoHoverDark } = renderHook(() => useNodeContainerStyles({
      selected: true,
      isReady: true,
      isPending: false,
      isCrashing: false,
      color: 'blue',
      colorMode: 'dark',
      isAutocompleteHovered: true,
    }));
    expect(autoHoverDark.current.containerClasses).toContain('border-transparent');

    const { result: autoHoverLight } = renderHook(() => useNodeContainerStyles({
      selected: true,
      isReady: true,
      isPending: false,
      isCrashing: false,
      color: 'blue',
      colorMode: 'light',
      isAutocompleteHovered: true,
    }));
    expect(autoHoverLight.current.containerClasses).toContain('border-transparent');
  });

  it('returns crashing and pending classes', () => {
    const { result: crashResult } = renderHook(() => useNodeContainerStyles({
      selected: false,
      isReady: false,
      isPending: false,
      isCrashing: true,
      color: 'blue',
      colorMode: 'dark'
    }));
    expect(crashResult.current.containerClasses).toContain('animate-crash-blink');
    expect(crashResult.current.containerClasses).toContain('border-red-600');

    const { result: pendingResult } = renderHook(() => useNodeContainerStyles({
      selected: false,
      isReady: false,
      isPending: true,
      isCrashing: false,
      color: 'blue',
      colorMode: 'dark'
    }));
    expect(pendingResult.current.containerClasses).toContain('border-red-500/50');
    expect(pendingResult.current.containerClasses).toContain('animate-pulse-slow');
  });

  it('clears workload selection classes when the autocomplete is hovered', () => {
    const { result } = renderHook(() => useNodeContainerStyles({
      selected: true,
      isReady: false,
      isPending: false,
      isCrashing: false,
      color: 'blue',
      colorMode: 'dark',
      variant: 'workload',
      isAutocompleteHovered: true,
    }));

    expect(result.current.containerClasses).toContain('border-transparent');
    expect(result.current.containerClasses).not.toContain('border-violet-500');
  });

  it('getRoleDragClasses returns role drag classes for compatible, incompatible, and hovered targets', () => {
    expect(getRoleDragClasses(false, 'Pod', true)).toBe('');
    expect(getRoleDragClasses(true, 'Internet', true)).toBe('role-drag-outside-ns');
    expect(getRoleDragClasses(true, 'Pod', true)).toBe('role-drag-inside-ns');
    expect(getRoleDragClasses(true, 'Pod', false)).toBe('');
    expect(getRoleDragClasses(true, undefined, false)).toBe('');
  });
});
