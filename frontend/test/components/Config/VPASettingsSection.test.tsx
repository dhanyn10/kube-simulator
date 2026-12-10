import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom';
import { VPASettingsSection } from '@/components/Config/VPASettingsSection';

describe('VPASettingsSection', () => {
  it('returns null when the node has no attached VPAs', () => {
    const { container } = render(
      <VPASettingsSection data={{ label: 'dep-1', type: 'Deployment' }} nodeId="dep-1" />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders the VPA trigger button with a count badge', () => {
    render(
      <VPASettingsSection
        data={{
          label: 'dep-1',
          type: 'Deployment',
          vpas: [
            { id: 'vpa-1', name: 'app-vpa', updateMode: 'Off' },
            { id: 'vpa-2', name: 'bg-vpa', updateMode: 'Auto' },
          ],
        }}
        nodeId="dep-1"
      />
    );

    expect(screen.getByTitle('Attached VPAs (2)')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });
});
