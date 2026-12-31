import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TrafficWeightProfileGallery } from '@/features/config/TrafficWeightProfileGallery';
import { WEB_MIXED_PROFILE } from '@/features/config/trafficWeightProfilePresets';

describe('TrafficWeightProfileGallery edge branches', () => {
  it('renders an applied profile card in light mode', () => {
    render(
      <TrafficWeightProfileGallery
        profiles={[WEB_MIXED_PROFILE]}
        activeProfileName={WEB_MIXED_PROFILE.name}
        colorMode="light"
        isSimulating={false}
        onApplyProfile={vi.fn()}
        onEditProfile={vi.fn()}
        onDeleteProfile={vi.fn().mockResolvedValue(undefined)}
        onClearProfile={vi.fn()}
        onCreateCustom={vi.fn()}
      />
    );

    const card = screen.getByTestId(`traffic-weight-card-${WEB_MIXED_PROFILE.name}`);
    expect(card.className).toContain('bg-blue-50');
    expect(card.className).toContain('border-blue-500');
    expect(screen.getByTestId(`apply-traffic-weight-${WEB_MIXED_PROFILE.name}`)).toHaveTextContent('Applied');
  });
});
