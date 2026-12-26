/**
 * Wall-clock throttle for synthetic (simulation-generated) terminal log lines.
 *
 * Purpose: `simulateAllResourceLogs` runs every simulation tick (15-150 ms at
 * higher speeds), which floods `terminalLogs` with near-identical lines. This
 * throttle keeps the UI feed readable by emitting at most one line per
 * (resource, normalized-signature) per window (1-5 s). It ALWAYS lets distinct
 * messages through and never throttles high-severity lines. It only filters the
 * in-memory UI feed, never the audit trail.
 */

import { splitTokens } from '@/lib/utils';

/** Default minimum gap between two emitted identical synthetic lines. */
export const DEFAULT_SYNTHETIC_LOG_THROTTLE_MS = 2000;
/** Lower bound for the configurable window. */
export const MIN_SYNTHETIC_LOG_THROTTLE_MS = 1000;
/** Upper bound for the configurable window. */
export const MAX_SYNTHETIC_LOG_THROTTLE_MS = 5000;

const SEVERITY_TOKEN = /\[(?:FATAL|ERROR|WARNING|WARN)\]/i;
// Bounded, single-character-class body with an explicit terminator keeps this
// linear: the negated class cannot match ']' and {1,40} is finite, so there is
// no overlapping alternative for the engine to backtrack into.
const LEADING_TIMESTAMP = /^\[[^\]]{1,40}\]/;

const isAllDigits = (value: string): boolean => {
  if (value.length === 0 || value.length > 3) return false;
  for (let digitIndex = 0; digitIndex < value.length; digitIndex++) {
    const code = value.codePointAt(digitIndex) ?? -1;
    if (code < 48 || code > 57) return false;
  }
  return true;
};

const isIpv4Token = (token: string): boolean => {
  const parts = token.split('.');
  if (parts.length !== 4) return false;
  return parts.every(isAllDigits);
};

const stripTrailingRepeat = (line: string): string => {
  if (!line.endsWith(')')) return line;
  const openIdx = line.lastIndexOf('(');
  if (openIdx === -1) return line;
  if (line.charAt(openIdx + 1) !== 'x') return line;
  let repeatIndex = openIdx + 2;
  let digitCount = 0;
  while (repeatIndex < line.length - 1) {
    const code = line.codePointAt(repeatIndex) ?? -1;
    if (code < 48 || code > 57) return line;
    digitCount++;
    repeatIndex++;
  }
  if (repeatIndex !== line.length - 1 || digitCount === 0) return line;
  return line.slice(0, openIdx);
};

/** Clamps a requested throttle window into the supported 1-5 s range. */
export const clampThrottleWindowMs = (ms: number): number => {
  if (!Number.isFinite(ms)) return DEFAULT_SYNTHETIC_LOG_THROTTLE_MS;
  return Math.min(MAX_SYNTHETIC_LOG_THROTTLE_MS, Math.max(MIN_SYNTHETIC_LOG_THROTTLE_MS, Math.round(ms)));
};

/** True for lines carrying a warning/error/fatal marker (never throttled). */
export const isHighSeverityLine = (line: string): boolean => SEVERITY_TOKEN.test(line);

/**
 * Collapses volatile tokens so replays of the same logical event share a key:
 * strips a leading timestamp and trailing `(xN)`, and masks IPv4 addresses.
 * Paths and status codes are intentionally preserved so genuinely different
 * lines remain distinct.
 */
export const normalizeLogSignature = (line: string): string => {
  let result = line
    .replace(LEADING_TIMESTAMP, '')
    .trimStart();
  result = stripTrailingRepeat(result);
  result = result.trimEnd();
  const tokens = splitTokens(result);
  result = tokens.map((token) => (isIpv4Token(token) ? '<ip>' : token)).join(' ');
  return result.trim();
};

/** Outcome of a throttle check for a single line. */
interface ThrottleDecision {
  /** Whether the line should be appended to the UI feed. */
  emit: boolean;
  /** Number of identical lines suppressed since the last emitted line. */
  suppressedDelta: number;
}

interface ThrottleRecord {
  lastEmitAt: number;
  suppressed: number;
}

/** A stateful throttle instance. */
interface LogThrottle {
  shouldEmit(resourceId: string, line: string, nowMs: number): ThrottleDecision;
  reset(): void;
}

/** Creates an isolated throttle instance (useful for tests and call sites). */
export const createLogThrottle = (windowMs: number = DEFAULT_SYNTHETIC_LOG_THROTTLE_MS): LogThrottle => {
  const records = new Map<string, ThrottleRecord>();
  const window = clampThrottleWindowMs(windowMs);

  return {
    shouldEmit(resourceId, line, nowMs) {
      const key = `${resourceId}|${normalizeLogSignature(line)}`;
      const record = records.get(key);

      // High-severity lines always surface; flush any pending suppressed count.
      if (isHighSeverityLine(line)) {
        const suppressedDelta = record?.suppressed ?? 0;
        records.set(key, { lastEmitAt: nowMs, suppressed: 0 });
        return { emit: true, suppressedDelta };
      }

      if (!record || nowMs - record.lastEmitAt >= window) {
        const suppressedDelta = record?.suppressed ?? 0;
        records.set(key, { lastEmitAt: nowMs, suppressed: 0 });
        return { emit: true, suppressedDelta };
      }

      record.suppressed += 1;
      return { emit: false, suppressedDelta: 0 };
    },
    reset() {
      records.clear();
    },
  };
};

/**
 * Shared throttle instances used by the simulation loop. Kept module-level so
 * their state persists across ticks; reset on simulation stop/clear to bound
 * memory. Two independent instances share one configured window:
 *  - synthetic terminal-log throttle (per-resource, drives the terminal feed)
 *  - simulation UI-log throttle (drives the LogModal "Simulation" scope)
 */
let throttleWindowMs = DEFAULT_SYNTHETIC_LOG_THROTTLE_MS;
let syntheticLogThrottle = createLogThrottle(throttleWindowMs);
let simulationUiLogThrottle = createLogThrottle(throttleWindowMs);

/** The active per-resource terminal-log throttle instance. */
export const getSyntheticLogThrottle = (): LogThrottle => syntheticLogThrottle;

/** The active LogModal "Simulation" throttle instance. */
export const getSimulationUiLogThrottle = (): LogThrottle => simulationUiLogThrottle;

/** The configured throttle window in milliseconds. */
export const getSyntheticLogThrottleWindowMs = (): number => throttleWindowMs;

/**
 * Rebuilds both shared throttles with a new window (clamped to 1-5 s) and
 * records it so callers can read the active value.
 */
export const setSyntheticLogThrottleWindowMs = (windowMs: number): void => {
  throttleWindowMs = clampThrottleWindowMs(windowMs);
  syntheticLogThrottle = createLogThrottle(throttleWindowMs);
  simulationUiLogThrottle = createLogThrottle(throttleWindowMs);
};

/** Clears terminal-log throttle memory (called when the simulation stops or logs clear). */
export const resetSyntheticLogThrottle = (): void => {
  syntheticLogThrottle.reset();
};

/** Clears LogModal simulation throttle memory. */
export const resetSimulationUiLogThrottle = (): void => {
  simulationUiLogThrottle.reset();
};

/** Clears both throttle memories. */
export const resetAllLogThrottles = (): void => {
  syntheticLogThrottle.reset();
  simulationUiLogThrottle.reset();
};
