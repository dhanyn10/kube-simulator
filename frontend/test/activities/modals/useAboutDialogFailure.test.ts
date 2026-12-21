import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

vi.mock('@/features/modals/aboutDialogHelpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/modals/aboutDialogHelpers')>();
  return {
    ...actual,
    fetchAboutData: vi.fn().mockRejectedValue(new Error('fetch failed')),
  };
});

vi.mock('@/features/logging/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/logging/logger')>();
  return {
    ...actual,
    logger: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  };
});

import { useAboutDialog } from '@/features/modals/useAboutDialog';
import { logger } from '@/features/logging/logger';

describe('useAboutDialog fetch failure', () => {
  it('logs an error when fetching about data rejects', async () => {
    renderHook(() => useAboutDialog({ isOpen: true }));

    await waitFor(() => {
      expect(logger.error).toHaveBeenCalledWith('Failed to fetch info:', expect.any(Error));
    });
  });
});
