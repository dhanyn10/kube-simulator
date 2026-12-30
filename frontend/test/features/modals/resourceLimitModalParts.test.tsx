import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  RESOURCE_LIMIT_DETAIL_COLUMNS,
  ResourceLimitFooter,
} from '@/features/modals/resourceLimitModalParts';

describe('resourceLimitModalParts edge branches', () => {
  it('renders dash fallbacks for missing CPU and memory values', () => {
    const row = {
      id: 'rl-1',
      name: 'empty',
      rawItem: { id: 'rl-1', name: 'empty' },
      ownerNode: { id: 'node-1', label: 'node', type: 'Pod' },
    };
    const cpuColumn = RESOURCE_LIMIT_DETAIL_COLUMNS.find((column) => column.key === 'cpu');
    const memoryColumn = RESOURCE_LIMIT_DETAIL_COLUMNS.find((column) => column.key === 'memory');
    if (!cpuColumn || !memoryColumn) throw new Error('Missing detail columns');

    const { container } = render(
      <>
        {cpuColumn.render(row)}
        {memoryColumn.render(row)}
      </>
    );

    const spans = Array.from(container.querySelectorAll('span'));
    expect(spans).toHaveLength(2);
    for (const span of spans) {
      expect(span.textContent).toBe('- / -');
    }
  });

  it('renders the light list-mode footer and triggers new and close actions', () => {
    const onNew = vi.fn();
    const onClose = vi.fn();

    render(
      <ResourceLimitFooter
        mode="list"
        colorMode="light"
        isFormInvalid={false}
        onNew={onNew}
        onClose={onClose}
        onSave={vi.fn()}
      />
    );

    const closeButton = screen.getByRole('button', { name: 'Close' });
    expect(closeButton.className).toContain('border-slate-300');

    fireEvent.click(screen.getByRole('button', { name: '+ New Resource Limit' }));
    fireEvent.click(closeButton);

    expect(onNew).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
