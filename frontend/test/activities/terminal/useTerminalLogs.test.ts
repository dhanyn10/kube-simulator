import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTerminalLogs, getTabClass } from '@/activities/terminal/useTerminalLogs';
describe('useTerminalLogs extra branch conditions', () => {
  it('covers getTabClass light mode non-active tab styling branch', () => {
    const activeClass = getTabClass('activity', 'activity', 'light');
    expect(activeClass).toContain('text-slate-900');

    const inactiveLight = getTabClass('logs', 'activity', 'light');
    expect(inactiveLight).toContain('text-slate-400 hover:text-slate-600');
  });

  it('handles activeLogs fallback when selected resource id is not present in terminalLogs', () => {
    const { result } = renderHook(() =>
      useTerminalLogs({
        terminalActiveTab: 'logs',
        terminalSelectedResourceId: 'res-unknown',
        setTerminalSelectedResourceId: vi.fn(),
        nodes: [{ id: 'res-1', type: 'Pod', data: {} } as any],
        activityLogs: ['activity line 1'],
        terminalLogs: {},
        searchQuery: '',
        pageSize: 10,
      })
    );

    expect(result.current.activeLogs).toEqual([]);
    expect(result.current.filteredLogs).toEqual([]);
  });

  it('handles activeLogs fallback when terminalActiveTab is logs but terminalSelectedResourceId is null', () => {
    const { result } = renderHook(() =>
      useTerminalLogs({
        terminalActiveTab: 'logs',
        terminalSelectedResourceId: null,
        setTerminalSelectedResourceId: vi.fn(),
        nodes: [],
        activityLogs: ['act 1'],
        terminalLogs: {},
        searchQuery: '',
        pageSize: 10,
      })
    );

    expect(result.current.activeLogs).toEqual([]);
  });

  it('filters active logs case-insensitively across query changes', () => {
    const { result } = renderHook(() =>
      useTerminalLogs({
        terminalActiveTab: 'activity',
        terminalSelectedResourceId: null,
        setTerminalSelectedResourceId: vi.fn(),
        nodes: [],
        activityLogs: ['Alpha event', 'beta event', 'ALPINE event'],
        terminalLogs: {},
        searchQuery: 'alp',
        pageSize: 10,
      })
    );

    expect(result.current.filteredLogs).toEqual(['Alpha event', 'ALPINE event']);
    expect(result.current.totalPages).toBe(1);
  });
});

describe('useTerminalLogs resource selection reconciliation', () => {
  const baseOptions = {
    terminalActiveTab: 'logs' as const,
    activityLogs: [],
    terminalLogs: {},
    searchQuery: '',
    pageSize: 10,
  };

  it('keeps a still-valid selection untouched', () => {
    const setSelected = vi.fn();
    renderHook(() =>
      useTerminalLogs({
        ...baseOptions,
        terminalSelectedResourceId: 'res-2',
        setTerminalSelectedResourceId: setSelected,
        nodes: [
          { id: 'res-1', type: 'Pod', data: {} } as any,
          { id: 'res-2', type: 'Deployment', data: {} } as any,
        ],
      })
    );

    expect(setSelected).not.toHaveBeenCalled();
  });

  it('falls back to the first loggable resource when the selected one is gone', () => {
    const setSelected = vi.fn();
    renderHook(() =>
      useTerminalLogs({
        ...baseOptions,
        terminalSelectedResourceId: 'res-deleted',
        setTerminalSelectedResourceId: setSelected,
        nodes: [
          { id: 'svc-1', type: 'Service', data: {} } as any,
          { id: 'res-1', type: 'Pod', data: {} } as any,
        ],
      })
    );

    expect(setSelected).toHaveBeenCalledWith('svc-1');
  });

  it('clears the selection when no loggable resources remain', () => {
    const setSelected = vi.fn();
    renderHook(() =>
      useTerminalLogs({
        ...baseOptions,
        terminalSelectedResourceId: 'res-1',
        setTerminalSelectedResourceId: setSelected,
        nodes: [{ id: 'cm-1', type: 'ConfigMap', data: {} } as any],
      })
    );

    expect(setSelected).toHaveBeenCalledWith(null);
  });

  it('lists StatefulSet resources as loggable', () => {
    const { result } = renderHook(() =>
      useTerminalLogs({
        ...baseOptions,
        terminalSelectedResourceId: 'sts-1',
        setTerminalSelectedResourceId: vi.fn(),
        nodes: [{ id: 'sts-1', type: 'StatefulSet', data: {} } as any],
      })
    );

    expect(result.current.loggableResources.map((node) => node.id)).toEqual(['sts-1']);
  });
});
