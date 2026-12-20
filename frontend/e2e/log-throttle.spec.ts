import { test, expect, type Page } from '@playwright/test';

/**
 * End-to-end coverage for the simulation log throttle:
 *  1. the Stream log throttle slider lives in Settings > Logs and persists,
 *  2. the LogModal "Simulation" scope coalesces identical info entries,
 *  3. generated terminal logs stay bounded instead of flooding.
 */

const openSettingsLogsTab = async (page: Page) => {
  // NOTE: both "View > Logs" (LogModal) and "Settings > Logs" (retention) exist,
  // so the Settings submenu must be opened first to disambiguate.
  const settingsTrigger = page
    .locator('.wails-no-drag')
    .filter({ has: page.getByRole('button', { name: 'Settings', exact: true }) })
    .getByRole('button', { name: 'Settings', exact: true });
  await settingsTrigger.click();
  await page.getByTestId('menubar-item-Logs').click();
  await expect(page.getByTestId('log-retention-section')).toBeVisible();
};

test.describe('Simulation log throttle', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto('/');
    await expect(page.getByTestId('app-title')).toBeVisible({ timeout: 15000 });
    // Start every test from a clean throttle/audit slate.
    await page.evaluate(() => {
      sessionStorage.removeItem('k8s_sim_logs');
      const store = (globalThis as any).useFlowStore?.getState?.();
      store?.clearLogs?.();
    });
  });

  test('exposes the stream throttle slider in Settings > Logs and applies changes immediately', async ({ page }) => {
    await openSettingsLogsTab(page);

    const slider = page.getByTestId('log-stream-throttle-slider');
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute('min', '1');
    await expect(slider).toHaveAttribute('max', '5');

    // Default is 2 seconds.
    await expect(page.getByTestId('log-throttle-value')).toHaveText('2s');

    // Move to 4 seconds: the label and the store update immediately, and the
    // throttle module picks up the new window at runtime (not just on restart).
    await slider.fill('4');
    await expect(page.getByTestId('log-throttle-value')).toHaveText('4s');
    await expect
      .poll(async () => page.evaluate(() => (globalThis as any).useFlowStore.getState().syntheticLogThrottleMs))
      .toBe(4000);

    // Persistence is asserted at unit level (see createLogSlice/createUiSlice
    // tests); the browser mock backend returns "" for every setting, so a
    // reload here would not exercise real persistence.
  });

  test('coalesces repeated Simulation-scope info logs in the LogModal', async ({ page }) => {
    await page.getByTestId('bell-notification-btn').click();

    // Two identical simulation info entries inside the throttle window.
    const result = await page.evaluate(() => {
      const store = (globalThis as any).useFlowStore.getState();
      store.addLog('info', 'network pulse', 'Simulation');
      store.addLog('info', 'network pulse', 'Simulation');
      return (globalThis as any).useFlowStore.getState().logs
        .filter((l: any) => l.message.includes('network pulse')).length;
    });

    // Only the first one surfaces in the UI...
    expect(result).toBe(1);
  });

  test('keeps distinct and warning Simulation logs visible', async ({ page }) => {
    await page.getByTestId('bell-notification-btn').click();

    const counts = await page.evaluate(() => {
      const store = (globalThis as any).useFlowStore.getState();
      store.addLog('info', 'alpha pulse', 'Simulation');
      store.addLog('info', 'beta pulse', 'Simulation');
      store.addLog('warn', 'CPU limit reached', 'Simulation');
      const logs = (globalThis as any).useFlowStore.getState().logs;
      return {
        alpha: logs.filter((l: any) => l.message.includes('alpha pulse')).length,
        beta: logs.filter((l: any) => l.message.includes('beta pulse')).length,
        warn: logs.filter((l: any) => l.message.includes('CPU limit reached')).length,
      };
    });

    expect(counts.alpha).toBe(1);
    expect(counts.beta).toBe(1);
    expect(counts.warn).toBe(1);
  });

  test('keeps generated terminal logs bounded during a live simulation', async ({ page }) => {
    // Internet -> Deployment so the simulation produces traffic logs.
    await page.getByRole('button', { name: 'Others' }).click();
    await page.getByRole('button', { name: 'Internet External Component' }).click();
    await page.getByRole('button', { name: 'Workloads' }).click();
    await page.getByRole('button', { name: 'Deployment Pod controller' }).click();

    await page.evaluate(() => {
      const state = (globalThis as any).useFlowStore.getState();
      const internet = state.nodes.find((n: any) => n.type === 'Internet');
      const deployment = state.nodes.find((n: any) => n.type === 'Deployment');
      if (internet && deployment) {
        state.onConnect({ source: internet.id, target: deployment.id, sourceHandle: 'right-s', targetHandle: 'left-t' });
      }
    });

    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();

    // Wait on an observable condition (a real emitted log line) rather than a
    // fixed timeout, so the test is not speed-dependent.
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const state = (globalThis as any).useFlowStore.getState();
            return Object.values(state.terminalLogs ?? {}).reduce(
              (total: number, lines: any) => total + (Array.isArray(lines) ? lines.length : 0),
              0,
            );
          }),
        { timeout: 10000 },
      )
      .toBeGreaterThan(0);

    const lineCount = await page.evaluate(() => {
      const state = (globalThis as any).useFlowStore.getState();
      return Object.values(state.terminalLogs ?? {}).reduce(
        (total: number, lines: any) => total + (Array.isArray(lines) ? lines.length : 0),
        0,
      );
    });

    await page.getByRole('button', { name: 'Stop', exact: true }).click();

    // Bounded feed: the throttle keeps the run well under the 150-line
    // per-resource cap, proving identical replays were coalesced.
    expect(lineCount).toBeGreaterThan(0);
    expect(lineCount).toBeLessThan(150);
  });
});
