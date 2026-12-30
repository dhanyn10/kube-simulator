import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VpaBadges } from '@/features/nodes/AttachedResourceBadges';
import { useFlowStore } from '@/store';

describe('AttachedResourceBadges VPA branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('inspects VPA badges with and without update mode and stops propagation when node id exists', () => {
    const setter = vi.spyOn(useFlowStore.getState(), 'setVpaModalTargetNode');
    const items = [
      { id: 'vpa-1', name: 'auto-vpa' },
      { id: 'vpa-2', name: 'auto-vpa-with-mode', updateMode: 'Auto' },
      { name: 'name-only-vpa' },
    ];

    const { rerender } = render(
      <VpaBadges items={items} nodeId="node-1" nodeLabel="Node 1" />
    );

    expect(screen.getByLabelText('Inspect VPA auto-vpa')).toHaveAttribute('title', 'VPA: auto-vpa');
    expect(screen.getByLabelText('Inspect VPA auto-vpa-with-mode')).toHaveAttribute(
      'title',
      'VPA: auto-vpa-with-mode (Mode: Auto)'
    );

    fireEvent.click(screen.getByLabelText('Inspect VPA auto-vpa'));
    expect(setter).toHaveBeenCalledWith({
      id: 'node-1',
      label: 'Node 1',
      initialItem: { id: 'vpa-1', name: 'auto-vpa' },
    });

    rerender(<VpaBadges items={items} nodeLabel="Node 1" />);
    fireEvent.click(screen.getByLabelText('Inspect VPA name-only-vpa'));
    expect(setter).toHaveBeenCalledTimes(1);
  });
});
