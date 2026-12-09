import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { DetachedTerminal } from '@/components/Terminal/DetachedTerminal';
import { getBackendGateway } from '@/gateway';
import { useFlowStore } from '@/store';
import '@testing-library/jest-dom';

vi.mock('@/components/Terminal/TerminalPanel', () => ({
  TerminalPanel: ({ isDetached, onAttachTerminal }: any) => (
    <div data-testid="mock-terminal-panel" data-detached={String(isDetached)}>
      <button type="button" data-testid="panel-attach" onClick={onAttachTerminal}>
        Panel attach
      </button>
    </div>
  ),
}));

describe('DetachedTerminal', () => {
  const syncActions = {
    broadcastTerminalCommand: vi.fn(),
    broadcastTerminalClear: vi.fn(),
    broadcastAttachTerminal: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark' });
  });

  it('renders the detached shell with an embedded terminal panel', () => {
    render(<DetachedTerminal syncActions={syncActions} />);

    expect(screen.getByText('Kube Terminal')).toBeInTheDocument();
    expect(screen.getByTestId('attach-terminal-btn')).toBeInTheDocument();
    expect(screen.getByTestId('close-terminal-window-btn')).toBeInTheDocument();
    expect(screen.getByTestId('mock-terminal-panel')).toHaveAttribute('data-detached', 'true');
  });

  it('broadcasts and emits attach requests from the title bar', () => {
    const emitEvent = vi.spyOn(getBackendGateway(), 'emitEvent');
    render(<DetachedTerminal syncActions={syncActions} />);

    fireEvent.click(screen.getByTestId('attach-terminal-btn'));

    expect(syncActions.broadcastAttachTerminal).toHaveBeenCalledTimes(1);
    expect(emitEvent).toHaveBeenCalledWith('terminal-attach-request');
  });

  it('uses the same attach handler in the embedded panel', () => {
    render(<DetachedTerminal syncActions={syncActions} />);

    fireEvent.click(screen.getByTestId('panel-attach'));

    expect(syncActions.broadcastAttachTerminal).toHaveBeenCalledTimes(1);
  });

  it('renders the light-mode shell, header, and buttons', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const { container } = render(<DetachedTerminal syncActions={syncActions} />);

    expect(container.firstChild).toHaveClass('bg-slate-50');
    expect(container.querySelector('header')).toHaveClass('bg-white');
    expect(screen.getByTestId('attach-terminal-btn')).toHaveClass('hover:bg-slate-100');
    expect(screen.getByTestId('close-terminal-window-btn')).toHaveClass('hover:bg-slate-100');
  });
});
