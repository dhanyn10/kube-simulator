import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { InternetConfig } from '@/features/config/InternetConfig';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';

const modalPropsSpy = vi.hoisted(() => vi.fn());

vi.mock('@/features/config/InternetProfileModal', () => ({
  InternetProfileModal: (props: any) => {
    modalPropsSpy(props);
    return (
      <div>
        <button type="button" onClick={props.onClose}>Mock modal close</button>
        <button type="button" onClick={props.onDetach}>Mock modal detach</button>
      </div>
    );
  },
}));

describe('InternetConfig modal callback branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.history.pushState({}, '', '/');
    useFlowStore.setState({
      colorMode: 'dark',
      isSimulating: false,
      nodes: [],
      edges: [],
      activeSimulationEdges: [],
      isInternetProfileModalOpen: false,
      isInternetProfileModalDetached: false,
      internetProfileTargetId: null,
    });
  });

  afterEach(() => {
    globalThis.history.pushState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('opens without setting a target when the node has no id and wires modal close/detach callbacks', async () => {
    const openSpy = vi.spyOn(getBackendGateway(), 'openTrafficProfileWindow').mockResolvedValue(false);
    const nodeWithoutId = {
      type: 'Internet',
      data: {
        label: 'Internet',
        traffic: 100,
        displaySettings: { traffic: true },
      },
    };

    render(
      <InternetConfig
        selectedNode={nodeWithoutId}
        performUpdate={vi.fn()}
        toggleVisibility={vi.fn()}
      />
    );

    await act(async () => {
      fireEvent.click(screen.getByText('Explore More'));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(openSpy).toHaveBeenCalled();
    expect(useFlowStore.getState().internetProfileTargetId).toBeNull();
    expect(modalPropsSpy).toHaveBeenCalled();
    expect(modalPropsSpy.mock.calls.at(-1)?.[0].isOpen).toBe(true);

    fireEvent.click(screen.getByText('Mock modal close'));
    fireEvent.click(screen.getByText('Mock modal detach'));
    expect(screen.getByText('Mock modal close')).toBeInTheDocument();
  });
});
