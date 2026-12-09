import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Settings, Users } from 'lucide-react';
import { SettingsModalShell, useSettingsTabs } from '@/components/Modals/SettingsModalShell';

const tabs = [
  { value: 'general', label: 'General', icon: Settings, tabSubtitle: 'General options' },
  { value: 'team', label: 'Team', icon: Users, tabSubtitle: 'Team options' },
];

describe('SettingsModalShell', () => {
  it('strips the Settings suffix, marks the active tab, and forwards interactions', () => {
    const onClose = vi.fn();
    const onTabChange = vi.fn();

    render(
      <SettingsModalShell
        isOpen
        onClose={onClose}
        title="Team Settings"
        icon={Settings}
        iconColorClass="text-amber-500"
        accent="amber"
        tabs={tabs}
        activeTab="general"
        onTabChange={onTabChange}
        testIdPrefix="team"
      >
        <div>content</div>
      </SettingsModalShell>
    );

    // Title ends with " Settings" -> suffix stripped from the subtitle label.
    expect(screen.getByText('General options for this Team')).toBeInTheDocument();

    const selected = screen.getByTestId('team-tab-general');
    const unselected = screen.getByTestId('team-tab-team');
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(selected).toHaveAttribute('aria-current', 'page');
    expect(unselected).toHaveAttribute('aria-pressed', 'false');
    expect(unselected).not.toHaveAttribute('aria-current');

    fireEvent.click(unselected);
    expect(onTabChange).toHaveBeenCalledWith('team');

    fireEvent.click(screen.getByText('Done'));
    expect(onClose).toHaveBeenCalled();
  });

  it('falls back to the first tab and keeps a title without the Settings suffix', () => {
    render(
      <SettingsModalShell
        isOpen
        onClose={vi.fn()}
        title="HPA Configuration"
        icon={Settings}
        iconColorClass="text-rose-500"
        accent="rose"
        tabs={tabs}
        activeTab="missing"
        onTabChange={vi.fn()}
        testIdPrefix="fallback"
      >
        <div>content</div>
      </SettingsModalShell>
    );

    // find() misses -> tabs[0] subtitle; title has no suffix -> unchanged label.
    expect(screen.getByText('General options for this HPA Configuration')).toBeInTheDocument();
  });
});

describe('useSettingsTabs', () => {
  it('follows the requested initial tab when the dialog opens and ignores changes while closed', () => {
    const { result, rerender } = renderHook(
      ({ isOpen, initialTab }: { isOpen: boolean; initialTab: string }) =>
        useSettingsTabs(isOpen, initialTab),
      { initialProps: { isOpen: false, initialTab: 'general' } }
    );

    // Closed on mount -> the sync effect does nothing.
    expect(result.current.activeTab).toBe('general');

    // Opening syncs the requested tab.
    rerender({ isOpen: true, initialTab: 'team' });
    expect(result.current.activeTab).toBe('team');

    act(() => result.current.setActiveTab('general'));
    expect(result.current.activeTab).toBe('general');

    // Changing the requested tab while open also re-syncs.
    rerender({ isOpen: true, initialTab: 'general' });
    expect(result.current.activeTab).toBe('general');

    act(() => result.current.setActiveTab('team'));

    // Closing does not resync even when the requested tab changes.
    rerender({ isOpen: false, initialTab: 'general' });
    expect(result.current.activeTab).toBe('team');
  });
});
