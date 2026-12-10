import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVpaModal } from '@/activities/modals/useVpaModal';
import { K8sVpaItem } from '@/types';

describe('useVpaModal', () => {
  it('initializes with default state when initialVpa is null or undefined', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    const { result } = renderHook(() =>
      useVpaModal(true, 'node-1', null, onSave, onClose)
    );

    expect(result.current.vpaName).toMatch(/^vpa-/);
    expect(result.current.updateMode).toBe('Off');
    expect(result.current.editingItemId).toBeUndefined();
  });

  it('populates fields from initialVpa when provided', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const initialVpa: K8sVpaItem = { id: 'vpa-1', name: 'prod-vpa', updateMode: 'Auto' };

    const { result } = renderHook(() =>
      useVpaModal(true, 'node-1', initialVpa, onSave, onClose)
    );

    expect(result.current.vpaName).toBe('prod-vpa');
    expect(result.current.updateMode).toBe('Auto');
    expect(result.current.editingItemId).toBe('vpa-1');
  });

  it('saves a sanitized name with the selected update mode', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    const { result } = renderHook(() =>
      useVpaModal(true, 'node-1', null, onSave, onClose)
    );

    act(() => {
      result.current.setVpaName('My Custom VPA');
      result.current.setUpdateMode('Recreate');
    });

    act(() => {
      result.current.handleSave();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0];
    expect(saved.name).toBe('my-custom-vpa');
    expect(saved.updateMode).toBe('Recreate');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('loads a recorded profile or a blank template on demand', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    const { result } = renderHook(() =>
      useVpaModal(true, 'node-1', null, onSave, onClose)
    );

    act(() => {
      result.current.loadVpa({ id: 'vpa-loaded', name: 'loaded-vpa', updateMode: 'Initial' });
    });
    expect(result.current.vpaName).toBe('loaded-vpa');
    expect(result.current.updateMode).toBe('Initial');
    expect(result.current.editingItemId).toBe('vpa-loaded');

    act(() => {
      result.current.handleSave();
    });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'vpa-loaded' }));

    act(() => {
      result.current.loadVpa(null);
    });
    expect(result.current.editingItemId).toBeUndefined();
    expect(result.current.vpaName).toMatch(/^vpa-/);
    expect(result.current.updateMode).toBe('Off');
  });

  it('falls back to unnamed-vpa when the name is empty', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    const { result } = renderHook(() =>
      useVpaModal(true, 'node-1', null, onSave, onClose)
    );

    act(() => {
      result.current.setVpaName('');
    });
    act(() => {
      result.current.handleSave();
    });

    expect(onSave.mock.calls[0][0].name).toBe('unnamed-vpa');
  });

  it('does not load a profile while the modal is closed', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    const { result } = renderHook(() =>
      useVpaModal(false, 'node-1', { id: 'vpa-1', name: 'prod-vpa', updateMode: 'Auto' }, onSave, onClose)
    );

    expect(result.current.vpaName).toBe('app-vpa');
    expect(result.current.updateMode).toBe('Off');
  });

  it('falls back for missing name/update mode and when crypto is unavailable', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const { result } = renderHook(() => useVpaModal(true, 'node-1', null, onSave, onClose));

    act(() => {
      result.current.loadVpa({ id: 'vpa-x', name: '', updateMode: undefined as any });
    });
    expect(result.current.vpaName).toBe('app-vpa');
    expect(result.current.updateMode).toBe('Off');

    vi.stubGlobal('crypto', {});
    try {
      act(() => {
        result.current.loadVpa(null);
      });
      expect(result.current.vpaName).toMatch(/^vpa-\d+$/);
    } finally {
      vi.unstubAllGlobals();
    }

    vi.stubGlobal('crypto', undefined);
    try {
      act(() => {
        result.current.loadVpa(null);
      });
      expect(result.current.vpaName).toMatch(/^vpa-\d+$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
