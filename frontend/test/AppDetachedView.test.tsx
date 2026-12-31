import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AppDetachedView } from '@/AppDetachedView';

vi.mock('@/features/layout', () => ({
  DetachedLeftSidebar: () => <div data-testid="detached-left-sidebar" />,
  DetachedRightSidebar: () => <div data-testid="detached-right-sidebar" />,
}));

vi.mock('@/features/terminal', () => ({
  DetachedTerminal: ({ syncActions }: { syncActions: unknown }) => (
    <div data-testid="detached-terminal" data-sync={String(Boolean(syncActions))} />
  ),
}));

vi.mock('@/features/monitoring', () => ({
  DetachedMonitoring: () => <div data-testid="detached-monitoring" />,
}));

vi.mock('@/features/config', () => ({
  DetachedTrafficProfile: () => <div data-testid="detached-traffic-profile" />,
}));

describe('AppDetachedView', () => {
  it.each([
    ['monitoring', 'detached-monitoring'],
    ['sidebar-left', 'detached-left-sidebar'],
    ['sidebar-right', 'detached-right-sidebar'],
    ['terminal', 'detached-terminal'],
    ['traffic-profile', 'detached-traffic-profile'],
  ])('renders the %s detached view', (mode, testId) => {
    const { getByTestId } = render(<AppDetachedView mode={mode} syncActions={{}} />);
    expect(getByTestId(testId)).toBeInTheDocument();
  });

  it('renders nothing for an unknown or null mode', () => {
    const { container } = render(<AppDetachedView mode="unknown-mode" syncActions={{}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
