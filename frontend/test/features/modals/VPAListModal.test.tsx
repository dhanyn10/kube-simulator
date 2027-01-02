import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VPAListModal } from '@/features/modals/VPAListModal';
import { useFlowStore } from '@/store';

const vpas = [
  { id: 'vpa-1', name: 'app-vpa', updateMode: 'Off' as const },
  { id: 'vpa-2', name: 'bg-vpa', updateMode: 'Auto' as const },
];

describe('VPAListModal', () => {
  it('renders attached VPA profiles with their update mode', () => {
    useFlowStore.setState({ colorMode: 'dark' });

    render(
      <VPAListModal
        isOpen
        onClose={vi.fn()}
        targetNodeLabel="web"
        vpas={vpas}
        onEditVpa={vi.fn()}
        onDeleteVpa={vi.fn()}
        onAddNewVpa={vi.fn()}
      />
    );

    expect(screen.getByText('Attached Vertical Pod Autoscalers')).toBeDefined();
    expect(screen.getByText('app-vpa')).toBeDefined();
    expect(screen.getByText('bg-vpa')).toBeDefined();
    expect(screen.getByText('Update mode: Off')).toBeDefined();
    expect(screen.getByText('Update mode: Auto')).toBeDefined();
    const overridden = screen.getByTitle('overridden by bg-vpa');
    expect(overridden.textContent).toBe('Update mode: Off');
    expect(overridden.className).toContain('line-through');
  });

  it('triggers add-new and close from the footer', () => {
    useFlowStore.setState({ colorMode: 'dark' });
    const onClose = vi.fn();
    const onAddNewVpa = vi.fn();

    render(
      <VPAListModal
        isOpen
        onClose={onClose}
        vpas={vpas}
        onEditVpa={vi.fn()}
        onDeleteVpa={vi.fn()}
        onAddNewVpa={onAddNewVpa}
      />
    );

    fireEvent.click(screen.getByText('Add VPA'));
    expect(onClose).toHaveBeenCalled();
    expect(onAddNewVpa).toHaveBeenCalled();
  });
});
