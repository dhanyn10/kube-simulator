import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attachInternetProfileModalToMainWindow,
  closeInternetProfileModal,
  closeTrafficProfileWindowProgrammatically,
  consumeProgrammaticTrafficProfileClose,
} from '@/hooks/sidebarSyncHelpers';
import { logger } from '@/features/logging/logger';

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('sidebarSyncHelpers traffic profile window handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('releases the pending close marker when closing a traffic profile window returns false', async () => {
    const gw = { closeTrafficProfileWindow: vi.fn().mockResolvedValue(false) } as any;

    await expect(closeTrafficProfileWindowProgrammatically(gw)).resolves.toBe(false);
    expect(consumeProgrammaticTrafficProfileClose()).toBe(false);
  });

  it('logs a warning when attaching the modal fails to close the detached window', async () => {
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const store = {
      internetProfileTargetId: 'net-1',
      setInternetProfileModalDetached: vi.fn(),
      setInternetProfileModalOpen: vi.fn(),
    } as any;
    const gw = { closeTrafficProfileWindow: vi.fn().mockRejectedValue(new Error('close failed')) } as any;

    attachInternetProfileModalToMainWindow(store, gw);
    await flushMicrotasks();

    expect(store.setInternetProfileModalDetached).toHaveBeenCalledWith(false);
    expect(store.setInternetProfileModalOpen).toHaveBeenCalledWith(true);
    expect(warnSpy).toHaveBeenCalledWith(
      '[sidebarSync] Failed to close Traffic Profile window after attach:',
      expect.any(Error)
    );
  });

  it('logs a warning when closing the modal fails to close the detached window', async () => {
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const store = {
      setInternetProfileModalDetached: vi.fn(),
      setInternetProfileModalOpen: vi.fn(),
      setInternetProfileTargetId: vi.fn(),
    } as any;
    const gw = { closeTrafficProfileWindow: vi.fn().mockRejectedValue(new Error('close failed')) } as any;

    closeInternetProfileModal(store, gw);
    await flushMicrotasks();

    expect(store.setInternetProfileModalDetached).toHaveBeenCalledWith(false);
    expect(store.setInternetProfileModalOpen).toHaveBeenCalledWith(false);
    expect(store.setInternetProfileTargetId).toHaveBeenCalledWith(null);
    expect(warnSpy).toHaveBeenCalledWith(
      '[sidebarSync] Failed to close Traffic Profile window:',
      expect.any(Error)
    );
  });

  it('does not decrement the pending close marker below zero', async () => {
    let resolveClose: (closed: boolean) => void = () => {};
    const gw = {
      closeTrafficProfileWindow: vi.fn(
        () => new Promise<boolean>((resolve) => { resolveClose = resolve; })
      ),
    } as any;

    const pendingClose = closeTrafficProfileWindowProgrammatically(gw);
    expect(consumeProgrammaticTrafficProfileClose()).toBe(true);
    resolveClose(false);

    await expect(pendingClose).resolves.toBe(false);
    expect(consumeProgrammaticTrafficProfileClose()).toBe(false);
  });

  it('attaches the internet profile modal without reopening it when no target is selected', async () => {
    const store = {
      internetProfileTargetId: null,
      setInternetProfileModalDetached: vi.fn(),
      setInternetProfileModalOpen: vi.fn(),
    } as any;
    const gw = {
      closeTrafficProfileWindow: vi.fn().mockResolvedValue(false),
    } as any;

    attachInternetProfileModalToMainWindow(store, gw);
    await flushMicrotasks();

    expect(store.setInternetProfileModalDetached).toHaveBeenCalledWith(false);
    expect(store.setInternetProfileModalOpen).not.toHaveBeenCalled();
    expect(gw.closeTrafficProfileWindow).toHaveBeenCalledTimes(1);
  });
});
