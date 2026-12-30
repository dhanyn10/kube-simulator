import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CombinedProfileCard } from '@/features/config/CombinedProfileCard';
import type { CombinedProfile } from '@/types';

const makeProfile = (overrides: Partial<CombinedProfile> = {}): CombinedProfile => ({
  name: 'Combo',
  trafficProfile: {
    name: 'Traffic A',
    hourly: { '00:00': 1200 },
  },
  weightProfile: {
    name: 'Weight A',
    entries: [{ id: 'e1', label: 'Read', probability: 1, weight: 1 }],
  },
  ...overrides,
});

const baseProps = {
  isSimulating: false,
  onApply: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn().mockResolvedValue(undefined),
};

describe('CombinedProfileCard edge branches', () => {
  it('renders an applied card in light mode with the applied styling', () => {
    render(
      <CombinedProfileCard
        {...baseProps}
        profile={makeProfile({ name: 'Applied Combo' })}
        isApplied
        isDark={false}
      />
    );

    const card = screen.getByTestId('combined-profile-card-Applied Combo');
    expect(card.className).toContain('bg-blue-50');
    expect(screen.getByTestId('apply-combined-profile-Applied Combo')).toHaveTextContent('Applied');
    expect(card.textContent).toContain('avg ×');
  });

  it('renders unapplied light cards with empty and non-numeric hourly values', () => {
    const onApply = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const missingHourly = makeProfile({
      name: 'Missing Hourly',
      trafficProfile: { name: 'Traffic Missing' } as any,
    });
    const zeroHourly = makeProfile({
      name: 'Zero Hourly',
      trafficProfile: { name: 'Traffic Zero', hourly: { '00:00': 0 } },
    });

    render(
      <>
        <CombinedProfileCard
          {...baseProps}
          profile={missingHourly}
          isApplied={false}
          isDark={false}
          onApply={onApply}
          onEdit={onEdit}
          onDelete={onDelete}
        />
        <CombinedProfileCard
          {...baseProps}
          profile={zeroHourly}
          isApplied={false}
          isDark={false}
        />
      </>
    );

    const card = screen.getByTestId('combined-profile-card-Missing Hourly');
    expect(card.className).toContain('bg-white');
    expect(card.textContent).toContain('Traffic Missing');
    expect(card.textContent).toContain('Weight A');
    expect(screen.getByTestId('apply-combined-profile-Zero Hourly')).toHaveTextContent('Apply');

    fireEvent.click(screen.getByTestId('apply-combined-profile-Missing Hourly'));
    fireEvent.click(screen.getByLabelText('Edit Missing Hourly'));
    fireEvent.click(screen.getByLabelText('Delete Missing Hourly'));

    expect(onApply).toHaveBeenCalledWith('Missing Hourly');
    expect(onEdit).toHaveBeenCalledWith('Missing Hourly');
    expect(onDelete).toHaveBeenCalledWith('Missing Hourly');
  });
});
