import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ItemDetailSection } from '@/features/modals/attachedResourceOverviewDetails';

describe('attachedResourceOverviewDetails VPA rendering', () => {
  it('renders VPA update mode in dark and light themes with Off fallback', () => {
    const { rerender } = render(
      <ItemDetailSection type="VPA" item={{ updateMode: 'Auto' }} isDark />
    );
    expect(screen.getByText(/Update mode: Auto/)).toBeInTheDocument();

    rerender(<ItemDetailSection type="VPA" item={{}} isDark={false} />);
    expect(screen.getByText(/Update mode: Off/)).toBeInTheDocument();
  });
});
