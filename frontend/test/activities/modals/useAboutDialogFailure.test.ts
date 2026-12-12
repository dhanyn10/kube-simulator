import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

vi.mock('@/activities/modals/aboutDialogHelpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/activities/modals/aboutDialogHelpers')>();
  return {
    ...actual,
    fetchAboutData: vi.fn().mockRejectedValue(new Error('fetch failed')),
  };
});

vi.mock('@/lib/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/logger')>();
  return {
    ...actual,
    logger: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  };
});

import { useAboutDialog } from '@/activities/modals/useAboutDialog';
import { logger } from '@/lib/logger';

describe('useAboutDialog fetch failure', () => {
  it('logs an error when fetching about data rejects', async () => {
    renderHook(() => useAboutDialog({ isOpen: true }));

    await waitFor(() => {
      expect(logger.error).toHaveBeenCalledWith('Failed to fetch info:', expect.any(Error));
    });
  });
});
