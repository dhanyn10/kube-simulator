import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ComponentRowGroup } from '@/features/modals/ResourcePrecedenceTable';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';

describe('ResourcePrecedenceTable edge branches', () => {
  it('handles drag events on empty-data component rows', () => {
    const item: OverviewItem = {
      id: 'empty-1',
      name: 'empty-secret',
      rawItem: { id: 'empty-1', name: 'empty-secret', secretData: [] },
      ownerNode: { id: 'pod-1', label: 'pod-1', type: 'Pod' },
    };
    const onDrop = vi.fn();
    const onDragOver = vi.fn();

    render(
      <table>
        <tbody>
          <ComponentRowGroup
            item={item}
            cmIndex={2}
            totalCms={3}
            groupItems={[item]}
            profileName="profile"
            isDark={false}
            isDragging={false}
            isDragOver={false}
            prefix="sec"
            resourceType="Secret"
            accentColor="rose"
            onDragStart={vi.fn()}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onDragEnd={vi.fn()}
            onMoveItem={vi.fn()}
            onEditItem={vi.fn()}
            onDeleteItem={vi.fn()}
          />
        </tbody>
      </table>
    );

    const row = screen.getByTestId('sec-id-empty-1').closest('tr');
    if (!row) throw new Error('Missing empty precedence row');

    fireEvent.dragOver(row);
    fireEvent.drop(row);

    expect(onDragOver).toHaveBeenCalledWith(expect.anything(), 2);
    expect(onDrop).toHaveBeenCalledWith(expect.anything(), 2);
  });
});
