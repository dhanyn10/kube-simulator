import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DEFAULT_SYNTHETIC_LOG_THROTTLE_MS,
  MAX_SYNTHETIC_LOG_THROTTLE_MS,
  MIN_SYNTHETIC_LOG_THROTTLE_MS,
  clampThrottleWindowMs,
  createLogThrottle,
  getSyntheticLogThrottle,
  isHighSeverityLine,
  normalizeLogSignature,
  resetSyntheticLogThrottle,
  setSyntheticLogThrottleWindowMs,
} from '@/features/logging/logThrottle';

describe('logThrottle', () => {
  describe('clampThrottleWindowMs', () => {
    it('clamps into the 1-5 s range and falls back on invalid input', () => {
      expect(clampThrottleWindowMs(2000)).toBe(2000);
      expect(clampThrottleWindowMs(0)).toBe(MIN_SYNTHETIC_LOG_THROTTLE_MS);
      expect(clampThrottleWindowMs(-500)).toBe(MIN_SYNTHETIC_LOG_THROTTLE_MS);
      expect(clampThrottleWindowMs(60_000)).toBe(MAX_SYNTHETIC_LOG_THROTTLE_MS);
      expect(clampThrottleWindowMs(Number.NaN)).toBe(DEFAULT_SYNTHETIC_LOG_THROTTLE_MS);
    });
  });

  describe('isHighSeverityLine', () => {
    it('detects warning/error/fatal markers in either case', () => {
      expect(isHighSeverityLine('[FATAL] OOM in app')).toBe(true);
      expect(isHighSeverityLine('[WARNING] CPU limit reached')).toBe(true);
      expect(isHighSeverityLine('[error] boom')).toBe(true);
      expect(isHighSeverityLine('GET /healthz 200 OK')).toBe(false);
    });
  });

  describe('normalizeLogSignature', () => {
    it('strips leading timestamps and trailing repeat counters', () => {
      expect(normalizeLogSignature('[2025-01-01T10:00:00.000Z] hello')).toBe('hello');
      expect(normalizeLogSignature('hello (x3)')).toBe('hello');
    });

    it('masks IPv4 addresses so replays share a signature', () => {
      const a = normalizeLogSignature('[2025-01-01T10:00:00Z] 10.244.0.1 - GET /healthz - 200 OK - web');
      const b = normalizeLogSignature('[2025-01-01T10:00:05Z] 10.244.0.99 - GET /healthz - 200 OK - web');
      expect(a).toBe(b);
    });

    it('keeps genuinely different messages distinct', () => {
      const a = normalizeLogSignature('10.0.0.1 - GET /metrics - 200 OK - web');
      const b = normalizeLogSignature('10.0.0.1 - GET /healthz - 200 OK - web');
      expect(a).not.toBe(b);
    });

    it('keeps malformed IPv4 and trailing parentheticals unchanged', () => {
      expect(normalizeLogSignature('1.2.ab.4')).toBe('1.2.ab.4');
      expect(normalizeLogSignature('hello)')).toBe('hello)');
      expect(normalizeLogSignature('hello (y3)')).toBe('hello (y3)');
      expect(normalizeLogSignature('hello (xa)')).toBe('hello (xa)');
      expect(normalizeLogSignature('hello (x)')).toBe('hello (x)');
    });

    it('falls back to the negative sentinel when codePointAt returns undefined', () => {
      const spy = vi.spyOn(String.prototype, 'codePointAt').mockReturnValue(undefined);
      try {
        expect(normalizeLogSignature('1.2.ab.4')).toBe('1.2.ab.4');
        expect(normalizeLogSignature('hello (x1a)')).toBe('hello (x1a)');
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe('createLogThrottle', () => {
    it('emits the first line then suppresses identical replays within the window', () => {
      const throttle = createLogThrottle(2000);
      expect(throttle.shouldEmit('pod-1', 'hello', 1000)).toEqual({ emit: true, suppressedDelta: 0 });
      expect(throttle.shouldEmit('pod-1', 'hello', 1500)).toEqual({ emit: false, suppressedDelta: 0 });
      expect(throttle.shouldEmit('pod-1', 'hello', 2500)).toEqual({ emit: false, suppressedDelta: 0 });
    });

    it('emits again once the window elapses and reports the suppressed count', () => {
      const throttle = createLogThrottle(2000);
      throttle.shouldEmit('pod-1', 'hello', 1000);
      throttle.shouldEmit('pod-1', 'hello', 1200);
      throttle.shouldEmit('pod-1', 'hello', 1400);
      // Window elapsed: emit and flush the two suppressed lines.
      expect(throttle.shouldEmit('pod-1', 'hello', 3100)).toEqual({ emit: true, suppressedDelta: 2 });
    });

    it('never suppresses high-severity lines', () => {
      const throttle = createLogThrottle(2000);
      expect(throttle.shouldEmit('pod-1', '[WARNING] throttled', 1000).emit).toBe(true);
      expect(throttle.shouldEmit('pod-1', '[WARNING] throttled', 1100).emit).toBe(true);
      expect(throttle.shouldEmit('pod-1', '[WARNING] throttled', 1200).emit).toBe(true);
    });

    it('keeps distinct messages and distinct resources independent', () => {
      const throttle = createLogThrottle(2000);
      throttle.shouldEmit('pod-1', 'A', 1000);
      expect(throttle.shouldEmit('pod-1', 'B', 1000).emit).toBe(true);
      expect(throttle.shouldEmit('pod-2', 'A', 1000).emit).toBe(true);
    });

    it('reset clears memory so the next line emits immediately', () => {
      const throttle = createLogThrottle(2000);
      throttle.shouldEmit('pod-1', 'hello', 1000);
      throttle.shouldEmit('pod-1', 'hello', 1100);
      throttle.reset();
      expect(throttle.shouldEmit('pod-1', 'hello', 1150)).toEqual({ emit: true, suppressedDelta: 0 });
    });
  });

  describe('shared instance', () => {
    beforeEach(() => {
      setSyntheticLogThrottleWindowMs(DEFAULT_SYNTHETIC_LOG_THROTTLE_MS);
      resetSyntheticLogThrottle();
    });

    it('exposes a resettable shared instance and honours a new window', () => {
      expect(getSyntheticLogThrottle()).toBe(getSyntheticLogThrottle());

      setSyntheticLogThrottleWindowMs(60_000); // clamps to 5 s
      const throttle = getSyntheticLogThrottle();
      expect(throttle.shouldEmit('p', 'x', 0).emit).toBe(true);
      expect(throttle.shouldEmit('p', 'x', 4999).emit).toBe(false);
      expect(throttle.shouldEmit('p', 'x', 5000).emit).toBe(true);
    });
  });
});
