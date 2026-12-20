import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { setBackendGateway, MockBackendGateway } from '@/gateway';
import { LogRetentionSettingsSection } from '@/components/Settings/LogRetentionSettingsSection';

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

const baseInfo = {
  retainedBytes: 128 * MIB,
  maxTotalBytes: GIB,
  ceilingBytes: GIB,
  retentionDays: 14,
  logDirectory: '/var/logs/kube-simulator',
};

describe('LogRetentionSettingsSection', () => {
  let gateway: MockBackendGateway;
  const setThrottleMs = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
  });

  const renderSection = (colorMode: 'dark' | 'light' = 'dark', throttleMs = 2000, isActive = true) =>
    render(
      <LogRetentionSettingsSection
        colorMode={colorMode}
        isActive={isActive}
        throttleMs={throttleMs}
        setThrottleMs={setThrottleMs}
      />
    );

  it('shows usage, allows editing sliders, and persists on save', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({ ...baseInfo });
    const setDays = vi.spyOn(gateway, 'setLogRetentionDays').mockResolvedValue(true);
    const setBytes = vi.spyOn(gateway, 'setLogMaxTotalBytes').mockResolvedValue(true);

    render(<LogRetentionSettingsSection colorMode="dark" isActive />);

    await waitFor(() => expect(screen.getByTestId('log-directory')).toHaveTextContent('/var/logs/kube-simulator'));
    expect(screen.getByTestId('log-retention-days-value')).toHaveTextContent('14 days');

    // Change the retention slider to 7 days.
    fireEvent.change(screen.getByTestId('log-retention-days-slider'), { target: { value: '7' } });
    expect(screen.getByTestId('log-retention-days-value')).toHaveTextContent('7 days');

    // Change the size cap slider (MB) to 512.
    fireEvent.change(screen.getByTestId('log-size-cap-slider'), { target: { value: '512' } });
    expect(screen.getByTestId('log-size-cap-value')).toHaveTextContent('512 MB');

    fireEvent.click(screen.getByTestId('log-retention-save'));

    await waitFor(() => expect(setDays).toHaveBeenCalledWith(7));
    expect(setBytes).toHaveBeenCalledWith(512 * MIB);
  });

  it('uses singular "day" wording for a one-day window', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({ ...baseInfo, retentionDays: 1 });
    render(<LogRetentionSettingsSection colorMode="light" isActive />);
    await waitFor(() => expect(screen.getByTestId('log-retention-days-value')).toHaveTextContent('1 day'));
    expect(screen.getByTestId('log-retention-days-value').textContent).toBe('1 day');
  });

  it('refreshes and purges through the toolbar buttons', async () => {
    const info = vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({ ...baseInfo });
    const purge = vi.spyOn(gateway, 'purgeAllLogs').mockResolvedValue(2);

    render(<LogRetentionSettingsSection colorMode="dark" isActive />);
    await waitFor(() => expect(info).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByTestId('log-retention-refresh'));
    await waitFor(() => expect(info).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByTestId('log-purge-btn'));
    await waitFor(() => expect(purge).toHaveBeenCalledTimes(1));
    // Purge triggers a follow-up refresh.
    await waitFor(() => expect(info).toHaveBeenCalledTimes(3));
  });

  it('renders an error message when storage info cannot be loaded', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockRejectedValue(new Error('boom'));
    render(<LogRetentionSettingsSection colorMode="dark" isActive />);
    await waitFor(() => expect(screen.getByTestId('log-retention-error')).toBeInTheDocument());
    expect(screen.getByTestId('log-retention-error').textContent).toContain('Could not read log storage');
  });

  it('renders and updates the stream log throttle slider', () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({ ...baseInfo });

    renderSection('dark', 3000);

    expect(screen.getByTestId('log-throttle-value')).toHaveTextContent('3s');
    const slider = screen.getByTestId('log-stream-throttle-slider') as HTMLInputElement;
    expect(slider.min).toBe('1');
    expect(slider.max).toBe('5');

    fireEvent.change(slider, { target: { value: '5' } });
    expect(setThrottleMs).toHaveBeenCalledWith(5000);
  });

  it('renders an error message when saving fails', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({ ...baseInfo });
    vi.spyOn(gateway, 'setLogRetentionDays').mockRejectedValue(new Error('save-fail'));

    render(<LogRetentionSettingsSection colorMode="dark" isActive />);
    await waitFor(() => expect(screen.getByTestId('log-retention-save')).toBeEnabled());

    fireEvent.click(screen.getByTestId('log-retention-save'));
    await waitFor(() => expect(screen.getByTestId('log-retention-error')).toBeInTheDocument());
    expect(screen.getByTestId('log-retention-error').textContent).toContain('Could not save');
  });
});
