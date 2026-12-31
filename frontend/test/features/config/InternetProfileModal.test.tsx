import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import React from 'react';
import { InternetProfileModal } from '@/features/config/InternetProfileModal';
import { ECOMMERCE_PROFILE } from '@/features/config';
import { HOURS_OF_DAY } from '@/features/ui';
import { useFlowStore } from '@/store/useFlowStore';

const mockGetInternetProfiles = vi.fn();
const mockSaveInternetProfile = vi.fn();
const mockDeleteInternetProfile = vi.fn();
const mockOpenTrafficProfileWindow = vi.fn();

// Mock globalThis.go
beforeEach(() => {
  mockOpenTrafficProfileWindow.mockResolvedValue(true);
  (globalThis as any).go = {
    main: {
      App: {
        GetInternetProfiles: mockGetInternetProfiles,
        SaveInternetProfile: mockSaveInternetProfile,
        DeleteInternetProfile: mockDeleteInternetProfile,
        OpenTrafficProfileWindow: mockOpenTrafficProfileWindow
      }
    }
  };
});

describe('InternetProfileModal', () => {
  const mockPerformUpdate = vi.fn();
  const mockOnClose = vi.fn();

  const dummyNode = {
    id: 'node-internet-1',
    data: {
      label: 'Internet Connection',
      activeProfileName: ECOMMERCE_PROFILE.name,
      connectionProfile: ECOMMERCE_PROFILE
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetInternetProfiles.mockResolvedValue([]);
    mockSaveInternetProfile.mockResolvedValue(true);
    mockDeleteInternetProfile.mockResolvedValue(true);
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [],
      edges: [],
      activeSimulationEdges: [],
      isSimulating: false,
      isPaused: false,
      isInternetProfileModalOpen: false,
      isInternetProfileModalDetached: false,
      internetProfileTargetId: null,
    });
  });

  it('renders modal when isOpen is true and handles label fallback when label is missing', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={{ id: 'node-internet-1', data: {} }} // label missing -> fallback 'Internet'
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.getByText('Internet Connection Profile')).toBeDefined();
    expect(screen.getByText(/24-Hour Connection Simulation Profile Templates/i)).toBeDefined();
  });

  it('renders Traffic, Weight and Combine sidebar tabs inside the modal', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.getByTestId('internet-profile-tab-traffic')).toBeDefined();
    expect(screen.getByTestId('internet-profile-tab-weight')).toBeDefined();
    expect(screen.getByTestId('internet-profile-tab-combine')).toBeDefined();
    expect(screen.getByTestId('internet-profile-tab-traffic').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('internet-profile-tab-weight'));
    expect(await screen.findByText('Weight Profiles')).toBeDefined();
    expect(screen.getByTestId('internet-profile-tab-weight').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('internet-profile-tab-combine'));
    expect(await screen.findByText('Combine Traffic + Weight')).toBeDefined();
    expect(screen.getByTestId('internet-profile-tab-combine').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('internet-profile-tab-traffic'));
    expect(screen.getByText('Select Connection Simulation Profile')).toBeDefined();
  });

  it('preserves an unsaved weight draft when switching between sidebar tabs', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    fireEvent.click(screen.getByTestId('internet-profile-tab-weight'));
    await screen.findByText('Weight Profiles');
    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));

    const nameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Draft Mix' } });

    fireEvent.click(screen.getByTestId('internet-profile-tab-traffic'));
    expect(screen.getByText('Select Connection Simulation Profile')).toBeDefined();

    fireEvent.click(screen.getByTestId('internet-profile-tab-weight'));
    const restoredInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    expect(restoredInput.value).toBe('Draft Mix');
  });

  it('asks for confirmation before closing when a weight draft is unsaved', async () => {
    const confirmSpy = vi
      .spyOn(globalThis, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    fireEvent.click(screen.getByTestId('internet-profile-tab-weight'));
    await screen.findByText('Weight Profiles');
    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));
    const nameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Unsaved Mix' } });

    const closeButton = screen.getByLabelText('Close');
    fireEvent.click(closeButton);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy.mock.calls[0][0]).toContain('unsaved weight profile draft');
    expect(mockOnClose).not.toHaveBeenCalled();

    fireEvent.click(closeButton);
    expect(mockOnClose).toHaveBeenCalledTimes(1);

    confirmSpy.mockRestore();
  });

  it('shows the optional include weight selector in the Traffic tab and keeps weight controls in the Weight tab', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.getByTestId('traffic-weight-include')).toBeDefined();
    expect(screen.getByTestId('traffic-weight-include-select')).toBeDefined();
    expect(screen.getByText('Include Weight Profile')).toBeDefined();

    fireEvent.click(screen.getByTestId('internet-profile-tab-weight'));
    expect(await screen.findByText('Weight Profiles')).toBeDefined();
    expect(screen.getByTestId('create-traffic-weight-profile-btn')).toBeDefined();
  });

  it('evaluates isRed boolean based on outgoing edges and connected node statuses', async () => {
    // Case 1: 0 outgoing edges (isRed: true)
    useFlowStore.setState({
      isSimulating: true,
      nodes: [{ id: 'node-internet-1', type: 'Internet', data: {} }],
      edges: []
    });

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });
    const dot1 = screen.getByTestId('mini-active-traffic-dot');
    expect(dot1.querySelector('.fill-rose-500')).not.toBeNull();

    // Case 2: Edge with validationError: true (isRed: true)
    act(() => {
      useFlowStore.setState({
        nodes: [
          { id: 'node-internet-1', type: 'Internet', data: {} },
          { id: 'pod-1', type: 'Pod', data: { status: 'ready' } }
        ],
        edges: [
          { id: 'e1', source: 'node-internet-1', target: 'pod-1', data: { validationError: 'Error' } }
        ]
      });
    });
    const dot2 = screen.getByTestId('mini-active-traffic-dot');
    expect(dot2.querySelector('.fill-rose-500')).not.toBeNull();

    // Case 3: Edge pointing to unready Pod or Deployment (isRed: true)
    act(() => {
      useFlowStore.setState({
        nodes: [
          { id: 'node-internet-1', type: 'Internet', data: {} },
          { id: 'pod-1', type: 'Pod', data: { status: 'pending' } },
          { id: 'dep-1', type: 'Deployment', data: { status: 'unready' } }
        ],
        edges: [
          { id: 'e1', source: 'node-internet-1', target: 'pod-1', data: {} },
          { id: 'e2', source: 'node-internet-1', target: 'dep-1', data: {} }
        ]
      });
    });
    const dot3 = screen.getByTestId('mini-active-traffic-dot');
    expect(dot3.querySelector('.fill-rose-500')).not.toBeNull();

    // Case 4: Edge pointing to a healthy non-workload node such as a NodePort Service (isRed: false)
    act(() => {
      useFlowStore.setState({
        nodes: [
          { id: 'node-internet-1', type: 'Internet', data: {} },
          { id: 'svc-1', type: 'Service', data: { serviceType: 'NodePort', selector: 'web' } },
          { id: 'pod-web', type: 'Pod', data: { label: 'web', status: 'ready' } }
        ],
        edges: [{ id: 'e1', source: 'node-internet-1', target: 'svc-1', data: {} }]
      });
    });
    const dot4 = screen.getByTestId('mini-active-traffic-dot');
    expect(dot4.querySelector('.fill-emerald-400')).not.toBeNull();

    // Case 5: Edge pointing to ready Pod (isRed: false)
    act(() => {
      useFlowStore.setState({
        nodes: [
          { id: 'node-internet-1', type: 'Internet', data: {} },
          { id: 'pod-1', type: 'Pod', data: { status: 'ready' } }
        ],
        edges: [{ id: 'e1', source: 'node-internet-1', target: 'pod-1', data: {} }]
      });
    });
    const dot5 = screen.getByTestId('mini-active-traffic-dot');
    expect(dot5.querySelector('.fill-emerald-400')).not.toBeNull();

    // Case 6: one ready replica keeps the connection healthy even when a sibling is unready
    act(() => {
      useFlowStore.setState({
        nodes: [
          { id: 'node-internet-1', type: 'Internet', data: {} },
          { id: 'dep-1', type: 'Deployment', data: { label: 'web', status: 'ready' } },
          { id: 'pod-1', type: 'Pod', parentId: 'dep-1', data: { status: 'ready' } },
          { id: 'pod-2', type: 'Pod', parentId: 'dep-1', data: { status: 'pending' } }
        ],
        edges: [{ id: 'e1', source: 'node-internet-1', target: 'dep-1', data: {} }]
      });
    });
    const dot6 = screen.getByTestId('mini-active-traffic-dot');
    expect(dot6.querySelector('.fill-emerald-400')).not.toBeNull();
  });

  it('renders light mode styling, singular "1 Available Profile" label, and handles card background/button styling', async () => {
    useFlowStore.setState({ colorMode: 'light' });

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.getByText('1 Available Profile')).toBeDefined();

    // Verify Apply button and Details button in light mode
    const applyButton = screen.getByRole('button', { name: /Apply/i });
    expect(applyButton.className).toContain('border-blue-500');

    const detailsButton = screen.getByRole('button', { name: /Details/i });
    expect(detailsButton.className).toContain('bg-slate-100');
  });

  it('displays default Ecommerce profile template card, badge, and active traffic dots during simulation', async () => {
    useFlowStore.setState({ isSimulating: true });

    const activeSimNode = {
      ...dummyNode,
      data: {
        ...dummyNode.data,
        currentHourIndex: 5
      }
    };

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={activeSimNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    const matches = screen.getAllByText(ECOMMERCE_PROFILE.name);
    expect(matches.length).toBeGreaterThan(0);

    // Verify applied checkmark badge
    const badge = screen.getByTestId(`applied-badge-${ECOMMERCE_PROFILE.name.replaceAll(/\s+/g, '-')}`);
    expect(badge).toBeDefined();

    // Verify mini active traffic dot on active applied card
    const miniDot = screen.getByTestId('mini-active-traffic-dot');
    expect(miniDot).toBeDefined();
  });

  it('renders simulation overlay and notice in light mode', async () => {
    useFlowStore.setState({ isSimulating: true, colorMode: 'light' });

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    const pauseNotice = screen.getByText('Pause or Stop simulation to add custom profile');
    expect(pauseNotice).toBeDefined();
    expect(pauseNotice.className).toContain('text-amber-600');
  });

  it('handles custom profile cards with delete button, metrics summary formatting (<1000 and >=1000)', async () => {
    const customProfile = {
      name: 'Custom Heavy Load',
      hourly: { '00:00': 500, '01:00': 2500 }
    };
    mockGetInternetProfiles.mockResolvedValue([customProfile]);

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.getByText('Custom Heavy Load')).toBeDefined();
    expect(screen.getByText('2.5k')).toBeDefined();
    expect(screen.getByText('2 Available Profiles')).toBeDefined();

    // Delete custom profile button
    const deleteButton = screen.getByTitle('Delete Template');
    await act(async () => {
      fireEvent.click(deleteButton);
    });
    expect(mockDeleteInternetProfile).toHaveBeenCalledWith('Custom Heavy Load');
  });

  it('keeps the detail chart applied while editing a profile that is currently applied', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Details/i })[0]);
    });
    await act(async () => {
      useFlowStore.setState({ isSimulating: false, isPaused: true });
    });
    expect(screen.getByTestId('interactive-active-traffic-dot')).toBeDefined();

    const nameInput = screen.getByRole('textbox') as HTMLInputElement;
    expect(nameInput.disabled).toBe(false);
    fireEvent.change(nameInput, { target: { value: 'Renamed Active Profile' } });

    expect(screen.getByRole('button', { name: /Applied/i })).toBeDefined();
    expect(screen.getByTestId('interactive-active-traffic-dot')).toBeDefined();
  });

  it('shows detail simulation status badge with clock, actual traffic, and paused state', async () => {
    const nodeWithClock = {
      ...dummyNode,
      data: {
        ...dummyNode.data,
        currentMinuteIndex: 75,
        currentTraffic: 900,
      },
    };
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={nodeWithClock}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Details/i })[0]);
      useFlowStore.setState({ isSimulating: true, isPaused: false });
    });
    const liveBadge = screen.getByTestId('detail-simulation-status');
    expect(liveBadge.getAttribute('data-status')).toBe('live');
    expect(liveBadge.textContent).toContain('Simulation live · 01:15');
    expect(screen.getByTestId('detail-actual-traffic').textContent).toContain('900 req/min');

    await act(async () => {
      useFlowStore.setState({ isSimulating: false, isPaused: true });
    });
    const pausedBadge = screen.getByTestId('detail-simulation-status');
    expect(pausedBadge.getAttribute('data-status')).toBe('paused');
    expect(pausedBadge.textContent).toContain('Simulation paused · 01:15');
  });

  it('allows clicking Details to open detailed view, editing name and points, and saving/applying detailed profile', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    const detailsButtons = screen.getAllByRole('button', { name: /Details/i });
    expect(detailsButtons.length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.click(detailsButtons[0]);
    });

    expect(screen.getByText(/Back to Profiles Gallery/i)).toBeDefined();

    // Edit profile name in detail view
    const nameInput = screen.getByRole('textbox');
    fireEvent.change(nameInput, { target: { value: 'Updated E-Commerce Profile' } });

    // Click 'Applied' / 'Save & Apply Profile' button in details view
    const saveApplyBtn = screen.getByRole('button', { name: /Applied|Save & Apply Profile/i });
    await act(async () => {
      fireEvent.click(saveApplyBtn);
    });

    // handleSaveAndApplyDetailProfile returns viewMode to 'grid', verify grid header is shown
    expect(screen.getByText(/Select Connection Simulation Profile/i)).toBeDefined();
  });

  it('covers light mode profile card styling on line 59 and card selection in grid view on line 247', async () => {
    useFlowStore.setState({ colorMode: 'light' });

    const nodeWithUnselectedProfile = {
      id: 'node-internet-1',
      data: {
        label: 'Internet Connection',
        activeProfileName: 'Custom Unselected Profile',
        connectionProfile: { name: 'Custom Unselected Profile', hourly: { '00:00': 100 } }
      }
    };

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={nodeWithUnselectedProfile}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    // In grid view with light mode, ECOMMERCE_PROFILE card is unselected, hitting line 59
    const ecommerceTitle = screen.getByText(ECOMMERCE_PROFILE.name);
    const cardContainer = ecommerceTitle.closest('div');
    expect(cardContainer).toBeDefined();

    // Clicking Apply button on unselected card triggers handleApplyProfile on line 247
    const applyBtn = screen.getByRole('button', { name: /Apply Profile|Apply/i });
    await act(async () => {
      fireEvent.click(applyBtn);
    });
    expect(mockPerformUpdate).toHaveBeenCalledWith(expect.objectContaining({
      activeProfileName: ECOMMERCE_PROFILE.name,
    }));
  });

  it('covers Back to Profiles Gallery button on line 365 and onUpdateProfile callback on line 463 in details/custom view', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    // Open details view via Details button
    const detailsButtons = screen.getAllByRole('button', { name: /Details/i });
    await act(async () => {
      fireEvent.click(detailsButtons[0]);
    });

    // Click Back to Profiles Gallery button on line 365
    const backBtn = screen.getByRole('button', { name: /Back to Profiles Gallery/i });
    await act(async () => {
      fireEvent.click(backBtn);
    });
    expect(screen.getByText(/Select Connection Simulation Profile/i)).toBeDefined();

    // Enter custom view and test onUpdateProfile callback on line 463
    await act(async () => {
      fireEvent.click(screen.getByText('Add Custom Profile'));
    });

    // Drag / click on InteractiveTrafficChart canvas overlay to trigger onUpdateProfile on line 463
    const interactiveChartOverlay = screen.getByTestId('interactive-chart-canvas-overlay');
    await act(async () => {
      fireEvent.pointerDown(interactiveChartOverlay, { clientX: 50, clientY: 50 });
      fireEvent.pointerMove(interactiveChartOverlay, { clientX: 50, clientY: 40 });
      fireEvent.pointerUp(interactiveChartOverlay);
    });
  });

  it('allows switching to graphical custom profile creation view, updating points, randomizing graph, saving, and canceling', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    const addCustomCard = screen.getByText('Add Custom Profile');
    await act(async () => {
      fireEvent.click(addCustomCard);
    });

    expect(screen.getByText('Randomize Graph')).toBeDefined();

    // Edit custom profile name input
    const customNameInput = screen.getByRole('textbox');
    fireEvent.change(customNameInput, { target: { value: 'My Custom Profile' } });

    // Click Randomize Graph
    const randomizeBtn = screen.getByRole('button', { name: /Randomize Graph/i });
    await act(async () => {
      fireEvent.click(randomizeBtn);
    });

    // Save custom profile
    const saveCustomBtn = screen.getByRole('button', { name: /Save & Apply Custom Profile/i });
    await act(async () => {
      fireEvent.click(saveCustomBtn);
    });

    expect(mockSaveInternetProfile).toHaveBeenCalled();

    // Open custom view again and cancel
    const addCustomCardAgain = screen.getByText('Add Custom Profile');
    await act(async () => {
      fireEvent.click(addCustomCardAgain);
    });
    const cancelBtn = screen.getByText(/Cancel Custom Creation/i);
    await act(async () => {
      fireEvent.click(cancelBtn);
    });
  });

  it('displays Pause and Stop overlay buttons on profile cards and Add Custom Profile card during active simulation, invoking pauseSimulation and stopSimulation', async () => {
    const pauseSimulationMock = vi.fn();
    const stopSimulationMock = vi.fn();

    useFlowStore.setState({
      isSimulating: true,
      pauseSimulation: pauseSimulationMock,
      stopSimulation: stopSimulationMock
    });

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.getByText('Pause or Stop simulation to add custom profile')).toBeDefined();

    const pauseBtns = screen.getAllByTitle('Pause simulation to view details');
    expect(pauseBtns.length).toBeGreaterThan(0);
    fireEvent.click(pauseBtns[0]);
    expect(pauseSimulationMock).toHaveBeenCalled();

    const stopBtns = screen.getAllByTitle('Stop simulation to view details');
    expect(stopBtns.length).toBeGreaterThan(0);
    fireEvent.click(stopBtns[0]);
    expect(stopSimulationMock).toHaveBeenCalled();

    // Click Pause and Stop on the Add Custom Profile card overlay
    const customPauseBtn = screen
      .getAllByRole('button', { name: /^Pause$/i })
      .find((button) => !button.hasAttribute('disabled'));
    expect(customPauseBtn).toBeDefined();
    fireEvent.click(customPauseBtn!);
    expect(pauseSimulationMock).toHaveBeenCalledTimes(2);

    const customStopBtn = screen
      .getAllByRole('button', { name: /^Stop$/i })
      .find((button) => !button.hasAttribute('disabled'));
    expect(customStopBtn).toBeDefined();
    fireEvent.click(customStopBtn!);
    expect(stopSimulationMock).toHaveBeenCalledTimes(2);
  });

  it('renders modal cleanly without footer elements', async () => {
    const nodeWithoutProfile = {
      id: 'node-internet-1',
      data: {
        label: 'Internet Connection',
        connectionProfile: null
      }
    };

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={nodeWithoutProfile}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.queryByText(/Active Connection Profile:/i)).toBeNull();
  });

  it('renders Auto Save button in details view, triggers manual auto save on click, and displays Auto Saved state', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    const detailsButtons = screen.getAllByRole('button', { name: /Details/i });
    await act(async () => {
      fireEvent.click(detailsButtons[0]);
    });

    const autoSaveBtn = screen.getByTestId('auto-save-btn');
    expect(autoSaveBtn).toBeDefined();
    expect(screen.getByText('Auto Save')).toBeDefined();

    await act(async () => {
      fireEvent.click(autoSaveBtn);
    });

    expect(mockSaveInternetProfile).toHaveBeenCalled();
    expect(screen.getByText('Auto Saved')).toBeDefined();
  });

  it('shows Save Failed instead of Auto Saved when manual auto-save fails', async () => {
    mockSaveInternetProfile.mockResolvedValue(false);

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    const detailsButtons = screen.getAllByRole('button', { name: /Details/i });
    await act(async () => {
      fireEvent.click(detailsButtons[0]);
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('auto-save-btn'));
    });

    expect(screen.getByTestId('detail-save-error').textContent).toContain('Failed to save profile');
    expect(screen.getByText('Save Failed')).toBeDefined();
    expect(screen.queryByText('Auto Saved')).toBeNull();
  });

  it('covers getAutoSaveButtonClass line 59 in light mode and onUpdateProfile line 463 in custom profile view', async () => {
    // 1. Line 59: Light mode Auto Save button styling
    useFlowStore.setState({ colorMode: 'light' });

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    const detailsButtons = screen.getAllByRole('button', { name: /Details/i });
    await act(async () => {
      fireEvent.click(detailsButtons[0]);
    });

    const autoSaveBtn = screen.getByTestId('auto-save-btn');
    expect(autoSaveBtn.className).toContain('bg-slate-100');

    // 2. Line 463: onUpdateProfile in Custom Profile view
    const backBtn = screen.getByRole('button', { name: /Back to Profiles Gallery/i });
    await act(async () => {
      fireEvent.click(backBtn);
    });

    const addCustomCard = screen.getByText('Add Custom Profile');
    await act(async () => {
      fireEvent.click(addCustomCard);
    });

    // In InteractiveTrafficChart, the interval select changes intervalMinutes and triggers onUpdateProfile on line 463
    const intervalSelect = screen
      .getAllByRole('combobox')
      .find((el) => Array.from((el as HTMLSelectElement).options).some((option) => option.value === '30')) as HTMLSelectElement;
    expect(intervalSelect).toBeDefined();
    await act(async () => {
      fireEvent.change(intervalSelect, { target: { value: '30' } });
    });
  });

  it('covers minVal >= 1000 formatting on line 239 and maxVal < 1000 formatting on line 240', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      {
        name: 'High Range Profile',
        hourly: Object.fromEntries(HOURS_OF_DAY.map((h) => [h, 1500]))
      },
      {
        name: 'Low Range Profile',
        hourly: Object.fromEntries(HOURS_OF_DAY.map((h) => [h, 500]))
      }
    ]);

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    // High Range Profile has minVal = 1500 >= 1000 -> displays "1.5k" (line 239)
    expect(screen.getAllByText('1.5k').length).toBeGreaterThan(0);

    // Low Range Profile has maxVal = 500 < 1000 -> displays "500" (line 240)
    expect(screen.getAllByText('500').length).toBeGreaterThan(0);
  });

  it('uses the fixed Internet Connection Profile title even when the node has no id or label', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={{ data: {} }}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.getByText('Internet Connection Profile')).toBeDefined();
  });

  it('computes gallery min/max from sub-hourly keys as well', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      {
        name: 'SubHourly Spike',
        hourly: { '00:00': 100, '00:10': 5000 }
      }
    ]);

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    expect(screen.getByText('5.0k')).toBeDefined();
  });

  it('detaches the attached modal into a standalone Traffic Profile window', async () => {
    const onDetach = vi.fn();
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
          onDetach={onDetach}
        />
      );
    });

    const detachBtn = screen.getByTestId('traffic-profile-detach-btn');
    expect(detachBtn).toBeDefined();
    await act(async () => {
      fireEvent.click(detachBtn);
      await Promise.resolve();
    });

    expect(mockOpenTrafficProfileWindow).toHaveBeenCalled();
    expect(onDetach).toHaveBeenCalled();
    const state = useFlowStore.getState();
    expect(state.isInternetProfileModalDetached).toBe(true);
    expect(state.isInternetProfileModalOpen).toBe(true);
    expect(state.internetProfileTargetId).toBe('node-internet-1');
  });

  it('renders detached mode with attach and close controls without a modal dialog', async () => {
    const onAttach = vi.fn();
    const onClose = vi.fn();
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          detached
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
          onClose={onClose}
          onAttach={onAttach}
        />
      );
    });

    expect(screen.getByTestId('traffic-profile-modal-detached')).toBeDefined();
    expect(screen.getByText('Internet Connection Profile')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByTestId('attach-traffic-profile-btn'));
    expect(onAttach).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('close-traffic-profile-window-btn'));
    expect(onClose).toHaveBeenCalled();
  });

  it('locks profile apply, delete, add, and detail/custom actions while simulation is running', async () => {
    mockGetInternetProfiles.mockResolvedValue([{ name: 'Custom Lock Test', hourly: { '00:00': 500 } }]);
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Details/i })[0]);
    });

    await act(async () => {
      useFlowStore.setState({ isSimulating: true, isPaused: false });
    });

    expect((screen.getByTestId('auto-save-btn') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Applied|Save & Apply Profile/i }) as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Back to Profiles Gallery/i }));
    });

    for (const applyButton of screen.getAllByRole('button', { name: /^Apply$/i }) as HTMLButtonElement[]) {
      expect(applyButton.disabled).toBe(true);
    }
    const deleteButton = screen.getAllByTitle('Pause or stop the simulation to delete a profile')[0] as HTMLButtonElement;
    expect(deleteButton.disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Add Custom Profile/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('locks randomize and save actions in custom profile view while simulation is running', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add Custom Profile/i }));
    });
    await act(async () => {
      useFlowStore.setState({ isSimulating: true, isPaused: false });
    });

    expect((screen.getByRole('button', { name: /Randomize Graph/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Save & Apply Custom Profile/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows custom profile name and save errors in the custom creation view', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      { name: 'Existing Profile', hourly: { '00:00': 900 } }
    ]);

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByText('Add Custom Profile'));
    });

    const nameInput = screen.getByRole('textbox');
    fireEvent.change(nameInput, { target: { value: 'Existing Profile' } });
    expect(screen.getByTestId('custom-profile-name-error').textContent).toContain('Existing Profile');

    fireEvent.change(nameInput, { target: { value: 'Fresh Custom Profile' } });
    mockSaveInternetProfile.mockRejectedValue(new Error('Save failed'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save & Apply Custom Profile/i }));
    });

    expect(screen.getByTestId('custom-profile-save-error').textContent).toContain('Failed to save profile');
  });

  it('shows a name conflict error and disables saving when renaming to an existing profile', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      { name: 'Profile Alpha', hourly: { '00:00': 1000 } },
      { name: 'Profile Beta', hourly: { '00:00': 2000 } }
    ]);

    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Details/i })[1]);
    });

    const nameInput = screen.getByRole('textbox');
    fireEvent.change(nameInput, { target: { value: 'Profile Beta' } });

    expect(screen.getByTestId('detail-profile-name-error').textContent).toContain('Profile Beta');
    expect((screen.getByTestId('auto-save-btn') as HTMLButtonElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: /Applied|Save & Apply Profile/i }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('renders simulation controls in both attached and detached frames across simulation states', async () => {
    useFlowStore.setState({
      nodes: [{ id: 'node-internet-1', type: 'Internet', data: { label: 'Internet' } } as any],
      edges: [],
      isSimulating: false,
      isPaused: false,
    });

    const attached = render(
      <InternetProfileModal
        isOpen={true}
        onClose={mockOnClose}
        selectedNode={dummyNode}
        performUpdate={mockPerformUpdate}
      />
    );
    expect(screen.getByTestId('traffic-profile-simulation-controls')).toBeDefined();
    expect(screen.getByRole('button', { name: /play/i })).toBeDefined();
    attached.unmount();

    await act(async () => {
      useFlowStore.setState({ isSimulating: true, isPaused: false });
      render(
        <InternetProfileModal
          isOpen={true}
          detached
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
          onClose={mockOnClose}
          onAttach={vi.fn()}
        />
      );
    });
    const detachedControls = screen.getByTestId('traffic-profile-simulation-controls');
    expect(detachedControls).toBeDefined();
    expect(within(detachedControls).getByRole('button', { name: /pause/i })).toBeDefined();
    expect(within(detachedControls).getByRole('button', { name: /stop/i })).toBeDefined();

    await act(async () => {
      useFlowStore.setState({ isSimulating: false, isPaused: true });
    });
    expect(within(detachedControls).getByRole('button', { name: /resume/i })).toBeDefined();
    expect(within(detachedControls).getByRole('button', { name: /stop/i })).toBeDefined();
  });

  it('declines attach and detach when an unsaved weight draft discard is rejected', async () => {
    const confirmSpy = vi.spyOn(globalThis, 'confirm').mockReturnValue(false);
    const onAttach = vi.fn();
    const detachedRender = render(
      <InternetProfileModal
        isOpen={true}
        detached
        selectedNode={dummyNode}
        performUpdate={mockPerformUpdate}
        onClose={mockOnClose}
        onAttach={onAttach}
      />
    );

    fireEvent.click(screen.getByTestId('internet-profile-tab-weight'));
    await screen.findByText('Weight Profiles');
    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));
    const detachedNameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(detachedNameInput, { target: { value: 'Draft Attach' } });
    fireEvent.click(screen.getByTestId('attach-traffic-profile-btn'));
    expect(confirmSpy).toHaveBeenCalled();
    expect(onAttach).not.toHaveBeenCalled();
    detachedRender.unmount();

    mockOpenTrafficProfileWindow.mockClear();
    render(
      <InternetProfileModal
        isOpen={true}
        onClose={mockOnClose}
        selectedNode={dummyNode}
        performUpdate={mockPerformUpdate}
      />
    );
    fireEvent.click(screen.getByTestId('internet-profile-tab-weight'));
    await screen.findByText('Weight Profiles');
    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));
    const attachedNameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(attachedNameInput, { target: { value: 'Draft Detach' } });
    fireEvent.click(screen.getByTestId('traffic-profile-detach-btn'));
    expect(mockOpenTrafficProfileWindow).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('restores attached modal state when opening the detached window returns false', async () => {
    mockOpenTrafficProfileWindow.mockResolvedValueOnce(false);
    const onDetach = vi.fn();
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
          onDetach={onDetach}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('traffic-profile-detach-btn'));
      await Promise.resolve();
    });

    expect(onDetach).not.toHaveBeenCalled();
    const state = useFlowStore.getState();
    expect(state.isInternetProfileModalDetached).toBe(false);
    expect(state.isInternetProfileModalOpen).toBe(false);
    expect(state.internetProfileTargetId).toBeNull();
  });

  it('restores only the detached flag when opening the window rejects without onDetach', async () => {
    mockOpenTrafficProfileWindow.mockRejectedValueOnce(new Error('window failed'));
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('traffic-profile-detach-btn'));
      await Promise.resolve();
      await Promise.resolve();
    });

    const state = useFlowStore.getState();
    expect(state.isInternetProfileModalDetached).toBe(false);
    expect(state.isInternetProfileModalOpen).toBe(true);
    expect(state.internetProfileTargetId).toBe('node-internet-1');
  });

  it('detaches without setting a target id and shows grid delete failures', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      { name: 'Delete Fails', hourly: { '00:00': 100 } },
    ]);
    mockDeleteInternetProfile.mockRejectedValueOnce(new Error('delete failed'));
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={true}
          onClose={mockOnClose}
          selectedNode={{ data: {} }}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTitle('Delete Template'));
    });
    expect((await screen.findByTestId('traffic-profile-action-error')).textContent).toContain(
      'Failed to delete profile'
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId('traffic-profile-detach-btn'));
      await Promise.resolve();
    });

    expect(mockOpenTrafficProfileWindow).toHaveBeenCalled();
    expect(useFlowStore.getState().internetProfileTargetId).toBeNull();
  });

  it('keeps combine panel active in detached mode when isOpen is false', async () => {
    await act(async () => {
      render(
        <InternetProfileModal
          isOpen={false}
          detached
          onClose={mockOnClose}
          selectedNode={dummyNode}
          performUpdate={mockPerformUpdate}
        />
      );
    });

    fireEvent.click(screen.getByTestId('internet-profile-tab-combine'));
    expect(await screen.findByText('Combine Traffic + Weight')).toBeDefined();
    expect(screen.getByTestId('internet-profile-combine-section')).toBeDefined();
  });
});
