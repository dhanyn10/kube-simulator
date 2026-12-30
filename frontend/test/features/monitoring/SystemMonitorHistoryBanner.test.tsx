import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SystemMonitorHistoryBanner } from '@/features/monitoring/SystemMonitorHistoryBanner';

describe('SystemMonitorHistoryBanner edge branches', () => {
  it('renders light-theme styles and spins while loading', () => {
    render(
      <SystemMonitorHistoryBanner
        isDark={false}
        runId="run-42"
        pointCount={12}
        isLoading
        onReload={vi.fn()}
      />
    );

    const banner = screen.getByTestId('system-monitor-history-banner');
    expect(banner.className).toContain('bg-indigo-50');
    expect(banner.textContent).toContain('run-42');
    expect(banner.textContent).toContain('12 points');

    const reloadButton = screen.getByRole('button', { name: /Reload/i });
    expect(reloadButton.className).toContain('border-indigo-300');
    expect(reloadButton).toBeDisabled();
    expect(reloadButton.querySelector('svg')?.getAttribute('class')).toContain('animate-spin');
  });
});
