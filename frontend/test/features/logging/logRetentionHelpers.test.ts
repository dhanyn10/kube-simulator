import { describe, it, expect } from 'vitest';
import {
  LOG_STORAGE_CEILING_BYTES,
  MAX_LOG_RETENTION_DAYS,
  MIN_LOG_RETENTION_DAYS,
  DEFAULT_LOG_RETENTION_DAYS,
  bytesToMegabytes,
  clampRetentionDays,
  clampStorageBytes,
  formatBytes,
  getLogUsageBarClass,
  getLogUsagePercent,
  megabytesToBytes,
} from '@/features/logging/logRetentionHelpers';

describe('logRetentionHelpers', () => {
  it('formatBytes renders binary units and handles invalid input', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-10)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.00 KB');
    expect(formatBytes(1536)).toBe('1.50 KB');
    expect(formatBytes(20 * 1024)).toBe('20.0 KB'); // 10-99 range -> 1 decimal
    expect(formatBytes(200 * 1024)).toBe('200 KB'); // >=100 -> 0 decimals
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1.00 GB');
  });

  it('clampRetentionDays bounds into the allowed window', () => {
    expect(clampRetentionDays(0)).toBe(MIN_LOG_RETENTION_DAYS);
    expect(clampRetentionDays(-3)).toBe(MIN_LOG_RETENTION_DAYS);
    expect(clampRetentionDays(30.6)).toBe(MAX_LOG_RETENTION_DAYS);
    expect(clampRetentionDays(9999)).toBe(MAX_LOG_RETENTION_DAYS);
    expect(clampRetentionDays(Number.NaN)).toBe(DEFAULT_LOG_RETENTION_DAYS);
    expect(MAX_LOG_RETENTION_DAYS).toBe(30);
  });

  it('clampStorageBytes bounds into (0, ceiling]', () => {
    expect(clampStorageBytes(0)).toBe(LOG_STORAGE_CEILING_BYTES);
    expect(clampStorageBytes(-1)).toBe(LOG_STORAGE_CEILING_BYTES);
    expect(clampStorageBytes(500, 1024)).toBe(500);
    expect(clampStorageBytes(9999, 1024)).toBe(1024);
    expect(clampStorageBytes(1024 * 1024 * 500)).toBe(1024 * 1024 * 500);
    // A non-positive ceiling falls back to the built-in ceiling, so a small
    // positive request is accepted unchanged.
    expect(clampStorageBytes(500, 0)).toBe(500);
  });

  it('converts between megabytes and bytes', () => {
    expect(megabytesToBytes(2)).toBe(2 * 1024 * 1024);
    expect(bytesToMegabytes(2 * 1024 * 1024)).toBe(2);
    expect(bytesToMegabytes(0)).toBe(0);
  });

  it('computes usage percent safely and picks bar colours', () => {
    expect(getLogUsagePercent(null)).toBe(0);
    expect(getLogUsagePercent({ retainedBytes: 0, maxTotalBytes: 0, ceilingBytes: 0, retentionDays: 0, logDirectory: '' })).toBe(0);
    expect(getLogUsagePercent({ retainedBytes: 0, maxTotalBytes: 1024, ceilingBytes: 1024, retentionDays: 14, logDirectory: '' })).toBe(0);
    const half = getLogUsagePercent({ retainedBytes: 512, maxTotalBytes: 1024, ceilingBytes: 1024, retentionDays: 14, logDirectory: '' });
    expect(half).toBeCloseTo(50, 5);
    // Over-cap clamps to 100.
    expect(getLogUsagePercent({ retainedBytes: 4096, maxTotalBytes: 1024, ceilingBytes: 1024, retentionDays: 14, logDirectory: '' })).toBe(100);

    expect(getLogUsageBarClass(10)).toBe('bg-emerald-500');
    expect(getLogUsageBarClass(75)).toBe('bg-amber-500');
    expect(getLogUsageBarClass(95)).toBe('bg-rose-500');
  });
});
