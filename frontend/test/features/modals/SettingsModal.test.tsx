import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SettingsModal } from '@/features/modals/SettingsModal';
import { useFlowStore } from '@/store';
import { setBackendGateway, MockBackendGateway } from '@/gateway';

// Mock ResizeObserver for Headless UI Dialog
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

describe('SettingsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      isSidebarVisible: true,
      isRightSidebarVisible: true,
      isMonitoringOpen: false,
      isAutofocusEnabled: false,
      canvasBgVariant: 'dots',
      canvasBgColor: 'default',
      canvasBgOpacity: 0.6,
      cardDensity: 'compact',
    });

    // Mock globalThis.go for backend calls
    (globalThis as any).go = {
      main: {
        App: {
          SaveSetting: vi.fn().mockResolvedValue(true)
        }
      }
    };
  });

  it('renders correctly when open and switches tabs', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    expect(screen.getByText('Application Settings')).toBeDefined();

    // Left Sidebar navigation items
    const viewTabBtn = screen.getByRole('button', { name: 'View' });
    const canvasTabBtn = screen.getByRole('button', { name: 'Canvas' });
    expect(viewTabBtn).toBeDefined();
    expect(canvasTabBtn).toBeDefined();

    // Defaults to 'View' tab
    expect(screen.getByText('View & Layout Toggles')).toBeDefined();
    expect(screen.getByLabelText('Components Sidebar')).toBeDefined();
    expect(screen.queryByText('Canvas Customization')).toBeNull();

    // Click 'Canvas' tab
    fireEvent.click(canvasTabBtn);

    // Verify view toggles disappear and canvas customizations show up
    expect(screen.queryByText('View & Layout Toggles')).toBeNull();
    expect(screen.getByText('Canvas Customization')).toBeDefined();
    expect(screen.getByText('Dots Pattern')).toBeDefined();
    expect(screen.getByText('Lines Grid')).toBeDefined();

    // Click 'View' tab button back to trigger setActiveTab('view')
    fireEvent.click(viewTabBtn);
    expect(screen.getByText('View & Layout Toggles')).toBeDefined();
  });

  it('toggles View properties and updates Zustand store', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    // Active tab is View
    const sidebarCheckbox = screen.getByLabelText('Components Sidebar');
    fireEvent.click(sidebarCheckbox);
    expect(useFlowStore.getState().isSidebarVisible).toBe(false);

    const rightSidebarCheckbox = screen.getByLabelText('Configuration Sidebar');
    fireEvent.click(rightSidebarCheckbox);
    expect(useFlowStore.getState().isRightSidebarVisible).toBe(false);

    const simPanelCheckbox = screen.getByLabelText('Simulation Panel');
    fireEvent.click(simPanelCheckbox);
    expect(useFlowStore.getState().isMonitoringOpen).toBe(true);

    const autofocusCheckbox = screen.getByLabelText('Autofocus');
    fireEvent.click(autofocusCheckbox);
    expect(useFlowStore.getState().isAutofocusEnabled).toBe(true);

    const autoOpenCheckbox = screen.getByLabelText('Auto-open Terminal on Play');
    fireEvent.click(autoOpenCheckbox);
    expect(useFlowStore.getState().isTerminalAutoOpenOnPlay).toBe(true);
  });

  it('toggles card density between compact and normal', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    const densityCheckbox = screen.getByLabelText('Normal Card Density') as HTMLInputElement;
    expect(densityCheckbox.checked).toBe(false);

    fireEvent.click(densityCheckbox);
    expect(useFlowStore.getState().cardDensity).toBe('normal');

    fireEvent.click(densityCheckbox);
    expect(useFlowStore.getState().cardDensity).toBe('compact');
  });

  it('toggles global secret value visibility from display settings', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    const secretToggle = screen.getByLabelText('Show Secret Values') as HTMLInputElement;
    expect(secretToggle.checked).toBe(true);

    fireEvent.click(secretToggle);
    expect(useFlowStore.getState().showSecretValues).toBe(false);
  });

  it('updates canvas background variants on Canvas tab', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    // Click Canvas tab
    const canvasTabBtn = screen.getByRole('button', { name: 'Canvas' });
    fireEvent.click(canvasTabBtn);

    const linesBtn = screen.getByText('Lines Grid');
    fireEvent.click(linesBtn);
    expect(useFlowStore.getState().canvasBgVariant).toBe('lines');

    const dotsBtn = screen.getByText('Dots Pattern');
    fireEvent.click(dotsBtn);
    expect(useFlowStore.getState().canvasBgVariant).toBe('dots');
  });

  it('updates canvas opacity correctly on Canvas tab', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    // Click Canvas tab
    const canvasTabBtn = screen.getByRole('button', { name: 'Canvas' });
    fireEvent.click(canvasTabBtn);

    const slider = screen.getByLabelText('Canvas Opacity') as HTMLInputElement;
    fireEvent.change(slider, { target: { value: '0.8' } });
    expect(useFlowStore.getState().canvasBgOpacity).toBe(0.8);
  });

  it('updates background color and resets to default on Canvas tab', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    // Click Canvas tab
    const canvasTabBtn = screen.getByRole('button', { name: 'Canvas' });
    fireEvent.click(canvasTabBtn);

    // Select Red color (MATERIAL_COLORS[0].hex is var(--color-mat-red))
    const redBtn = screen.getByTitle('Red');
    fireEvent.click(redBtn);
    expect(useFlowStore.getState().canvasBgColor).toBe('var(--color-mat-red)');

    const resetBtn = screen.getByText('Reset to Default');
    fireEvent.click(resetBtn);
    expect(useFlowStore.getState().canvasBgColor).toBe('default');
  });

  it('renders correctly in light mode with light mode styling and calls onClose when closed', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const handleClose = vi.fn();

    render(<SettingsModal isOpen={true} onClose={handleClose} />);

    expect(screen.getByText('Application Settings')).toBeDefined();
    expect(screen.getByText('View & Layout Toggles')).toBeDefined();

    const closeBtn = screen.getByRole('button', { name: 'Close' });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalled();
  });

  it('updates grid snap size on Canvas tab', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Canvas' }));
    const gridSlider = screen.getByLabelText('Grid Snap Size') as HTMLInputElement;
    fireEvent.change(gridSlider, { target: { value: '40' } });
    expect(useFlowStore.getState().canvasGridSize).toBe(40);
  });

  it('manages canvas toolbar utilities from the Utilities tab', () => {
    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    const utilitiesTabBtn = screen.getByRole('button', { name: 'Utilities' });
    fireEvent.click(utilitiesTabBtn);

    expect(screen.getByText('Canvas Button Options')).toBeDefined();
    const autoArrangeToggle = screen.getByLabelText('Show Auto Arrange') as HTMLInputElement;
    expect(autoArrangeToggle.checked).toBe(false);

    fireEvent.click(autoArrangeToggle);
    expect(useFlowStore.getState().canvasControlVisibility['auto-arrange']).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Reset Controls' }));
    expect(useFlowStore.getState().canvasControlVisibility['auto-arrange']).toBe(false);
  });

  it('opens on the requested initial tab', () => {
    render(<SettingsModal isOpen={true} initialTab="utilities" onClose={() => {}} />);
    expect(screen.getByText('Canvas Button Options')).toBeDefined();
  });

  it('renders the Logs retention tab with usage and clamped controls', async () => {
    const gateway = new MockBackendGateway();
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({
      retainedBytes: 256 * 1024 * 1024,
      maxTotalBytes: 1024 * 1024 * 1024,
      ceilingBytes: 1024 * 1024 * 1024,
      retentionDays: 14,
      logDirectory: '/tmp/logs',
    });
    setBackendGateway(gateway);

    render(<SettingsModal isOpen={true} onClose={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Logs' }));

    expect(screen.getByText('Log Retention')).toBeDefined();
    await waitFor(() => expect(screen.getByTestId('log-directory').textContent).toBe('/tmp/logs'));
    expect(screen.getByTestId('log-retention-days-value').textContent).toBe('14 days');
    // 1 GiB cap renders as 1024 MB on the size slider.
    expect(screen.getByTestId('log-size-cap-value').textContent).toBe('1024 MB');

    // The size slider is bounded by the 1 GiB ceiling.
    const capSlider = screen.getByTestId('log-size-cap-slider') as HTMLInputElement;
    expect(capSlider.max).toBe('1024');
  });
});
