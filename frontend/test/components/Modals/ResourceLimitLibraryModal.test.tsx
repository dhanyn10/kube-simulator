import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ResourceLimitLibraryModal } from '@/components/Modals/ResourceLimitLibraryModal';
import { useFlowStore } from '@/store';

const item = {
  id: 'rl-1',
  name: 'standard',
  cpuRequest: '250m',
  cpuLimit: '500m',
  memoryRequest: '256Mi',
  memoryLimit: '512Mi',
};

describe('ResourceLimitLibraryModal', () => {
  it('offers reuse, override, edit, duplicate and delete actions for a library item', () => {
    useFlowStore.setState({ colorMode: 'dark' });
    const onAttach = vi.fn();
    const onDuplicate = vi.fn();
    const onEdit = vi.fn();
    const onCustomize = vi.fn();
    const onDelete = vi.fn();

    render(
      <ResourceLimitLibraryModal
        isOpen
        onClose={vi.fn()}
        targetNodeLabel="dep-1"
        activeItemId="rl-1"
        items={[item]}
        onAttach={onAttach}
        onDuplicate={onDuplicate}
        onEdit={onEdit}
        onCustomize={onCustomize}
        onDelete={onDelete}
        onCreate={vi.fn()}
      />
    );

    expect(screen.getByText('standard')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();

    fireEvent.click(screen.getByTitle('Reuse on this node'));
    fireEvent.click(screen.getByTitle('Override values for this node only'));
    fireEvent.click(screen.getByTitle('Edit shared profile (updates every user)'));
    fireEvent.click(screen.getByTitle('Duplicate profile'));
    fireEvent.click(screen.getByTitle('Delete from library'));

    expect(onAttach).toHaveBeenCalledWith(item);
    expect(onCustomize).toHaveBeenCalledWith(item);
    expect(onEdit).toHaveBeenCalledWith(item);
    expect(onDuplicate).toHaveBeenCalledWith(item);
    expect(onDelete).toHaveBeenCalledWith(item);
  });
});
