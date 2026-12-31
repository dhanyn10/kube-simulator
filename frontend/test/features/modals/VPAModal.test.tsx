import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VPAModal } from '@/features/modals/VPAModal';
import { useFlowStore } from '@/store';

const standard = { id: 'vpa-1', name: 'standard-vpa', updateMode: 'Off' as const };

describe('VPAModal', () => {
  beforeEach(() => {
    useFlowStore.setState({
      colorMode: 'dark',
      savedVpas: [standard],
      nodes: [],
      currentProject: { id: 1, name: 'Canvas A' } as any,
    });
  });

  it('opens in list mode and can switch to a new form and back', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <VPAModal isOpen onClose={onClose} targetNodeId="dep-1" onSave={onSave} initialViewMode="list" />
    );

    expect(screen.getByText('VPA List')).toBeDefined();
    expect(screen.getByText('standard-vpa')).toBeDefined();
    expect(screen.getByText('Update Mode')).toBeDefined();

    fireEvent.click(screen.getByText('+ New VPA'));
    expect(screen.getByText('VPA Name')).toBeDefined();

    fireEvent.click(screen.getByText('Back to VPA list'));
    expect(screen.getByText('VPA List')).toBeDefined();
  });

  it('saves a new profile from the form', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <VPAModal isOpen onClose={onClose} targetNodeId="dep-1" onSave={onSave} initialViewMode="list" />
    );

    fireEvent.click(screen.getByText('+ New VPA'));
    fireEvent.click(screen.getByText('Attach VPA'));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ updateMode: 'Off' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('reuses a recorded profile and closes the modal', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <VPAModal isOpen onClose={onClose} targetNodeId="dep-1" onSave={onSave} initialViewMode="list" />
    );

    fireEvent.click(screen.getByTitle('Reuse this recorded profile'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'vpa-1' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('edits a recorded profile by switching to the form', () => {
    render(
      <VPAModal isOpen onClose={vi.fn()} targetNodeId="dep-1" onSave={vi.fn()} initialViewMode="list" />
    );

    fireEvent.click(screen.getByTitle('Edit this recorded profile'));
    expect(screen.getByText('Edit VPA Autoscaling')).toBeDefined();
  });

  it('duplicates and deletes recorded profiles', () => {
    render(
      <VPAModal isOpen onClose={vi.fn()} targetNodeId="dep-1" onSave={vi.fn()} initialViewMode="list" />
    );

    fireEvent.click(screen.getByTitle('Duplicate profile'));
    expect(useFlowStore.getState().savedVpas.some((vpa) => vpa.name === 'standard-vpa copy')).toBe(true);

    fireEvent.click(screen.getAllByTitle('Delete from recorded profiles')[0]);
    expect(useFlowStore.getState().savedVpas).toHaveLength(1);
  });

  it('prefills the form when editing an initial profile', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <VPAModal isOpen onClose={onClose} targetNodeId="dep-1" initialVpa={standard} onSave={onSave} />
    );

    expect(screen.getByText('Edit VPA Autoscaling')).toBeDefined();
    expect(screen.getByDisplayValue('standard-vpa')).toBeDefined();
    expect(screen.getByText('Update VPA')).toBeDefined();
  });

  it('updates the VPA name and update mode from the form controls', () => {
    const onSave = vi.fn();

    render(
      <VPAModal isOpen onClose={vi.fn()} targetNodeId="dep-1" initialVpa={standard} onSave={onSave} />
    );

    fireEvent.change(screen.getByLabelText('VPA Name'), { target: { value: 'custom-vpa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Auto' }));
    fireEvent.click(screen.getByText('Update VPA'));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'custom-vpa', updateMode: 'Auto' })
    );
  });

  it('renders nothing when closed and shows the target subtitle when provided', () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    const { rerender } = render(
      <VPAModal isOpen={false} onClose={onClose} targetNodeId="dep-1" onSave={onSave} />
    );
    expect(screen.queryByText('Attach VPA Autoscaling')).toBeNull();

    rerender(
      <VPAModal
        isOpen
        onClose={onClose}
        targetNodeId="dep-1"
        targetNodeLabel="web"
        onSave={onSave}
      />
    );
    expect(screen.getByText('Target card: web')).toBeDefined();
  });

  it('renders a fallback Off update mode for recorded profiles without one', () => {
    useFlowStore.setState({
      savedVpas: [{ id: 'vpa-no-mode', name: 'no-mode' } as any],
    });

    render(
      <VPAModal
        isOpen
        onClose={vi.fn()}
        targetNodeId="dep-1"
        onSave={vi.fn()}
        initialViewMode="list"
      />
    );

    expect(screen.getByText('Off')).toBeDefined();
  });
});
