import { test, expect } from '@playwright/test';

test.describe('Traffic Simulation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('app-title')).toBeVisible({ timeout: 15000 });
  });

  test('Play/Stop simulation controls', async ({ page }) => {
    const playButton = page.getByRole('button', { name: 'Play', exact: true });
    await expect(playButton).toBeDisabled();

    await page.getByRole('button', { name: 'Others' }).click();
    await page.getByRole('button', { name: 'Internet External Component' }).click();
    await expect(playButton).toBeEnabled();

    await playButton.click();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  });

  test('Simulation metrics and dashboard', async ({ page }) => {
    // 1. Setup Architecture: Internet -> Deployment
    await page.getByRole('button', { name: 'Others' }).click();
    await page.getByRole('button', { name: 'Internet External Component' }).click();

    await page.getByRole('button', { name: 'Workloads' }).click();
    await page.getByRole('button', { name: 'Deployment Pod controller' }).click();

    // 2. Connect via store (Robust and clean)
    await page.evaluate(() => {
      const state = (globalThis as any).useFlowStore.getState();
      const internet = state.nodes.find((n: any) => n.type === 'Internet');
      const deployment = state.nodes.find((n: any) => n.type === 'Deployment');
      if (internet && deployment) {
        state.onConnect({ source: internet.id, target: deployment.id, sourceHandle: 'right-s', targetHandle: 'left-t' });
      }
    });

    // 3. Configure Deployment via Store
    await page.evaluate(() => {
      const state = (globalThis as any).useFlowStore.getState();
      const deployment = state.nodes.find((n: any) => n.type === 'Deployment');
      if (deployment) {
        state.updateNodeData(deployment.id, { webserver: 'nginx' });
      }
    });

    // 4. Start Simulation
    await page.getByRole('button', { name: 'Play', exact: true }).click();

    // 5. Check Dashboard in Detached System Monitor window
    const popupPromise = page.waitForEvent('popup');
    await page.getByText('View', { exact: true }).click();
    await page.getByText('System Monitor', { exact: true }).click();
    const monitorPage = await popupPromise;
    await expect(monitorPage.getByTestId('system-monitor-header')).toBeVisible();
    await expect(monitorPage.getByText('System Monitor', { exact: true })).toBeVisible();
    await expect(monitorPage.getByText('deployment', { exact: false }).last()).toBeVisible({ timeout: 10000 });
  });

  test('synchronizes playback state between main window and detached System Monitor', async ({ page }) => {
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
        state.updateNodeData(deployment.id, { webserver: 'nginx' });
      }
    });

    await page.getByRole('button', { name: 'Play', exact: true }).click();

    const popupPromise = page.waitForEvent('popup');
    await page.getByText('View', { exact: true }).click();
    await page.getByText('System Monitor', { exact: true }).click();
    const monitorPage = await popupPromise;
    const monitorControls = monitorPage.getByTestId('system-monitor-simulation-controls');
    await expect(monitorControls.getByRole('button', { name: /Pause/i })).toBeVisible({ timeout: 10000 });

    await page.evaluate(() => (globalThis as any).useFlowStore.getState().pauseSimulation());
    await expect(monitorControls.getByRole('button', { name: /Resume/i })).toBeVisible({ timeout: 5000 });

    await monitorControls.getByRole('button', { name: /Resume/i }).click();
    await expect(async () => {
      const state = await page.evaluate(() => {
        const s = (globalThis as any).useFlowStore.getState();
        return { isSimulating: s.isSimulating, isPaused: s.isPaused };
      });
      expect(state).toEqual({ isSimulating: true, isPaused: false });
    }).toPass({ timeout: 5000 });

    await page.evaluate(() => (globalThis as any).useFlowStore.getState().stopSimulation());
    await expect(monitorControls.getByRole('button', { name: /Start/i })).toBeVisible({ timeout: 5000 });
  });

  test('HPA scaling logic', async ({ page }) => {
    await page.getByRole('button', { name: 'Others' }).click();
    await page.getByRole('button', { name: 'Internet External Component' }).click();
    await page.getByRole('button', { name: 'Workloads' }).click();
    await page.getByRole('button', { name: 'Deployment Pod controller' }).click();
    await page.getByRole('button', { name: 'Scaling' }).click();
    await page.getByRole('button', { name: 'HPA Auto-scaling' }).click();

    // Verify HPA list modal opens and close it
    await expect(page.locator('dialog.modal-overlay')).toBeVisible();
    await page.locator('dialog.modal-overlay').getByRole('button', { name: 'Close' }).first().click();
    await expect(page.locator('dialog.modal-overlay')).not.toBeVisible();

    const deployment = page.locator('.react-flow__node-Deployment').first();

    // Configure nodes via store for reliability
    await page.evaluate(() => {
      const state = (globalThis as any).useFlowStore.getState();
      const internet = state.nodes.find((n: any) => n.type === 'Internet');
      const deployment = state.nodes.find((n: any) => n.type === 'Deployment');

      if (internet && deployment) {
        // Set low CPU limit and attached HPA target to trigger scaling reliably
        state.updateNodeData(deployment.id, {
          webserver: 'nginx',
          cpuRequest: '100m',
          cpuLimit: '100m',
          memoryRequest: '128Mi',
          memoryLimit: '128Mi',
          hpas: [{ id: 'hpa-1', name: 'app-hpa', targetCPU: 5, minReplicas: 1, maxReplicas: 5 }],
        });

        // Connect
        state.onConnect({ source: internet.id, target: deployment.id, sourceHandle: 'right-s', targetHandle: 'left-t' });
      }
    });

    await page.getByRole('button', { name: 'Play', exact: true }).click();

    // Observe scaling
    await expect(async () => {
      const text = await deployment.innerText();
      expect(text).toMatch(/replicas: [2-9]/);
    }).toPass({ timeout: 30000 });
  });
});
