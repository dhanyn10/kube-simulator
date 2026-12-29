import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { applyProfileClockWhenVisible, flushPendingProfileClock } from '@/hooks/profileClockVisibility';
import {
  getProfileSimulationClock,
  resetProfileSimulationClock,
} from '@/store/simulationClock';

const setDocumentHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: hidden,
  });
};

describe('profileClockVisibility', () => {
  const originalHiddenDescriptor = Object.getOwnPropertyDescriptor(document, 'hidden');

  beforeEach(() => {
    resetProfileSimulationClock();
    setDocumentHidden(false);
  });

  afterEach(() => {
    if (originalHiddenDescriptor) {
      Object.defineProperty(document, 'hidden', originalHiddenDescriptor);
    } else {
      delete (document as any).hidden;
    }
    resetProfileSimulationClock();
  });

  it('applies clock updates immediately while the detached window is visible', () => {
    applyProfileClockWhenVisible({ nodeId: 'net-1', currentMinuteIndex: 10 });
    expect(getProfileSimulationClock().currentMinuteIndex).toBe(10);
  });

  it('ignores flushing when hidden or when no clock is pending', () => {
    flushPendingProfileClock();
    expect(getProfileSimulationClock().nodeId).toBeNull();

    setDocumentHidden(true);
    applyProfileClockWhenVisible({ nodeId: 'net-1', currentMinuteIndex: 30 });
    flushPendingProfileClock();
    expect(getProfileSimulationClock().nodeId).toBeNull();
  });

  it('queues the latest clock while hidden and flushes on visibilitychange', () => {
    setDocumentHidden(true);
    applyProfileClockWhenVisible({ nodeId: 'net-1', currentMinuteIndex: 20 });
    applyProfileClockWhenVisible({ nodeId: 'net-1', currentMinuteIndex: 40 });
    expect(getProfileSimulationClock().nodeId).toBeNull();

    setDocumentHidden(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(getProfileSimulationClock()).toMatchObject({
      nodeId: 'net-1',
      currentMinuteIndex: 40,
    });
  });
});
