import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CanvasControlsPanel } from '@/features/layout/CanvasControlsPanel';
import { useFlowStore } from '@/store';
import { ReactFlowProvider } from '@xyflow/react';
import '@testing-library/jest-dom';

describe('CanvasControlsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      isAutofocusEnabled: false,
    });
  });

  it('renders canvas control buttons in dark mode and handles click callbacks', () => {
    const toggleAutofocusSpy = vi.spyOn(useFlowStore.getState(), 'toggleAutofocus');

    render(
      <ReactFlowProvider>
        <CanvasControlsPanel />
      </ReactFlowProvider>
    );

    const zoomInBtn = screen.getByTitle('Zoom In');
    const zoomOutBtn = screen.getByTitle('Zoom Out');
    const fitViewBtn = screen.getByTitle('Fit View');
    const autofocusBtn = screen.getByTitle('Enable Autofocus');

    // Ensure removed buttons are not present
    expect(screen.queryByTestId('align-all-cards-btn')).toBeNull();
    expect(screen.queryByTestId('canvas-profile-btn')).toBeNull();

    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomOutBtn);
    fireEvent.click(fitViewBtn);
    fireEvent.click(autofocusBtn);

    expect(toggleAutofocusSpy).toHaveBeenCalledTimes(1);
  });

  it('renders in light mode with autofocus enabled styling', () => {
    useFlowStore.setState({ colorMode: 'light', isAutofocusEnabled: true });

    render(
      <ReactFlowProvider>
        <CanvasControlsPanel />
      </ReactFlowProvider>
    );

    const autofocusBtn = screen.getByTitle('Disable Autofocus');
    expect(autofocusBtn).toBeInTheDocument();
  });

  it('triggers auto-layout and schedules fit view after arranging', () => {
    const autoLayoutSpy = vi.fn();
    const originalAutoLayout = useFlowStore.getState().autoLayout;
    useFlowStore.setState({
      autoLayout: autoLayoutSpy,
      canvasControlVisibility: {
        'zoom-in': true,
        'zoom-out': true,
        'fit-view': true,
        'auto-arrange': true,
        'focus-selection': false,
        'reset-view': false,
        autofocus: true,
      },
    });

    const rafSpy = vi.fn(() => 1);
    vi.stubGlobal('requestAnimationFrame', rafSpy);

    try {
      render(
        <ReactFlowProvider>
          <CanvasControlsPanel />
        </ReactFlowProvider>
      );

      fireEvent.click(screen.getByTestId('auto-layout-btn'));

      expect(autoLayoutSpy).toHaveBeenCalledWith('LR');
      expect(rafSpy).toHaveBeenCalledTimes(1);
    } finally {
      useFlowStore.setState({
        autoLayout: originalAutoLayout,
        canvasControlVisibility: {
          'zoom-in': true,
          'zoom-out': true,
          'fit-view': true,
          'auto-arrange': false,
          'focus-selection': false,
          'reset-view': false,
          autofocus: true,
        },
      });
      vi.unstubAllGlobals();
    }
  });

  it('enables focus selection when nodes are selected and handles reset view click', () => {
    useFlowStore.setState({
      canvasControlVisibility: {
        'zoom-in': true,
        'zoom-out': true,
        'fit-view': true,
        'auto-arrange': false,
        'focus-selection': true,
        'reset-view': true,
        autofocus: true,
      },
      nodes: [
        {
          id: 'sel-1',
          type: 'Pod',
          position: { x: 10, y: 10 },
          selected: true,
          width: 168,
          height: 92,
          data: {},
        },
      ],
    });

    render(
      <ReactFlowProvider>
        <CanvasControlsPanel />
      </ReactFlowProvider>
    );

    const focusBtn = screen.getByTestId('focus-selection-btn');
    expect(focusBtn).toBeEnabled();
    fireEvent.click(focusBtn);

    const resetBtn = screen.getByTestId('reset-view-btn');
    expect(resetBtn).toBeInTheDocument();
    fireEvent.click(resetBtn);

    useFlowStore.setState({
      canvasControlVisibility: {
        'zoom-in': true,
        'zoom-out': true,
        'fit-view': true,
        'auto-arrange': false,
        'focus-selection': false,
        'reset-view': false,
        autofocus: true,
      },
    });
  });

  it('renders the disabled focus-selection control with dimmed styling when nothing is selected', () => {
    useFlowStore.setState({
      nodes: [],
      canvasControlVisibility: {
        'zoom-in': true,
        'zoom-out': true,
        'fit-view': true,
        'auto-arrange': false,
        'focus-selection': true,
        'reset-view': false,
        autofocus: true,
      },
    });

    render(
      <ReactFlowProvider>
        <CanvasControlsPanel />
      </ReactFlowProvider>
    );

    const focusBtn = screen.getByTestId('focus-selection-btn');
    expect(focusBtn).toBeDisabled();
    expect(focusBtn.className).toContain('opacity-40');

    useFlowStore.setState({
      canvasControlVisibility: {
        'zoom-in': true,
        'zoom-out': true,
        'fit-view': true,
        'auto-arrange': false,
        'focus-selection': false,
        'reset-view': false,
        autofocus: true,
      },
    });
  });

  it('hides controls according to persisted visibility settings', () => {
    useFlowStore.setState({
      canvasControlVisibility: {
        'zoom-in': true,
        'zoom-out': true,
        'fit-view': true,
        'auto-arrange': false,
        'focus-selection': true,
        'reset-view': true,
        autofocus: true,
      },
    });

    render(
      <ReactFlowProvider>
        <CanvasControlsPanel />
      </ReactFlowProvider>
    );

    expect(screen.queryByTestId('auto-layout-btn')).toBeNull();
    expect(screen.getByTestId('reset-view-btn')).toBeInTheDocument();

    useFlowStore.setState({
      canvasControlVisibility: {
        'zoom-in': true,
        'zoom-out': true,
        'fit-view': true,
        'auto-arrange': false,
        'focus-selection': false,
        'reset-view': false,
        autofocus: true,
      },
    });
  });
});
