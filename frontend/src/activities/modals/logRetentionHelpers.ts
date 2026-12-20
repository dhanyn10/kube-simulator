/** Helpers for the Settings > Logs retention UI. */

import type { LogStorageInfo } from '@/gateway';

/** Hard ceiling mirrored from the backend: 1 GiB combined across all log files. */
export const LOG_STORAGE_CEILING_BYTES = 1024 * 1024 * 1024;

/** Minimum retention window the UI allows, in days. */
export const MIN_LOG_RETENTION_DAYS = 1;

/** Maximum retention window the UI allows, in days. */
export const MAX_LOG_RETENTION_DAYS = 30;

/** Default retention window applied when the backend reports nothing, in days. */
export const DEFAULT_LOG_RETENTION_DAYS = 14;

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/**
 * Formats a byte count as a human-readable string using binary units.
 *
 * @param bytes - Raw byte count; negative or non-finite input yields `0 B`.
 * @returns A compact string such as `512 KB` or `1.00 GB`.
 */
/** Picks the decimal precision that keeps a formatted byte value readable. */
const resolveByteDecimals = (value: number, unitIndex: number): number => {
  if (unitIndex === 0 || value >= 100) return 0;
  if (value >= 10) return 1;
  return 2;
};

/**
 * Formats a byte count as a human-readable string using binary units.
 *
 * @param bytes - Raw byte count; negative or non-finite input yields `0 B`.
 * @returns A compact string such as `512 KB` or `1.00 GB`.
 */
export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const decimals = resolveByteDecimals(value, unitIndex);
  return `${value.toFixed(decimals)} ${BYTE_UNITS[unitIndex]}`;
};

/**
 * Clamps a retention window into the allowed UI range.
 *
 * @param days - Requested retention in days; non-finite input falls back to the default.
 * @returns An integer between {@link MIN_LOG_RETENTION_DAYS} and {@link MAX_LOG_RETENTION_DAYS}.
 */
export const clampRetentionDays = (days: number): number => {
  if (!Number.isFinite(days)) return DEFAULT_LOG_RETENTION_DAYS;
  return Math.min(MAX_LOG_RETENTION_DAYS, Math.max(MIN_LOG_RETENTION_DAYS || 1, Math.round(days)));
};

/**
 * Clamps a storage cap into `[1, ceiling]` bytes.
 *
 * @param bytes - Requested cap in bytes.
 * @param ceiling - Hard upper bound; defaults to {@link LOG_STORAGE_CEILING_BYTES}.
 * @returns The clamped cap in whole bytes.
 */
export const clampStorageBytes = (bytes: number, ceiling: number = LOG_STORAGE_CEILING_BYTES): number => {
  const max = ceiling > 0 ? ceiling : LOG_STORAGE_CEILING_BYTES;
  if (!Number.isFinite(bytes) || bytes <= 0) return max;
  return Math.min(max, Math.round(bytes));
};

/**
 * Computes how full the log directory is relative to the active cap.
 *
 * @param info - Storage info returned by the backend.
 * @returns Usage percentage clamped to 0-100, or 0 when no cap is known.
 */
export const getLogUsagePercent = (info: LogStorageInfo | null): number => {
  if (!info || !Number.isFinite(info.maxTotalBytes) || info.maxTotalBytes <= 0) return 0;
  const percent = (info.retainedBytes / info.maxTotalBytes) * 100;
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return Math.min(100, percent);
};

/**
 * Resolves the colour class for the usage bar based on how close it is to the cap.
 *
 * @param percent - Usage percentage from {@link getLogUsagePercent}.
 * @returns A Tailwind background class.
 */
export const getLogUsageBarClass = (percent: number): string => {
  if (percent >= 90) return 'bg-rose-500';
  if (percent >= 70) return 'bg-amber-500';
  return 'bg-emerald-500';
};

/**
 * Converts megabytes to bytes for the storage-cap slider.
 *
 * @param megabytes - Size in MiB.
 * @returns The equivalent byte count.
 */
export const megabytesToBytes = (megabytes: number): number => Math.max(0, Math.round(megabytes)) * 1024 * 1024;

/**
 * Converts bytes to whole megabytes for the storage-cap slider.
 *
 * @param bytes - Size in bytes.
 * @returns The equivalent whole MiB count.
 */
export const bytesToMegabytes = (bytes: number): number => {
  if (!Number.isFinite(bytes) || bytes <= 0) return 0;
  return Math.round(bytes / (1024 * 1024));
};
