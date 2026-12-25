import { test, expect } from '@playwright/test';
import { E2E_BASE_URL, openDetachedTrafficProfile, openInternetConfigInMainWindow } from './trafficProfileHelpers';

async function mainStore(page: any): Promise<any> {
  return page.evaluate(async () => {
    const { useFlowStore } = await import('/src/store/index.ts');
    return useFlowStore.getState();
  });
}

test('opens Traffic Profile detached by default and attaches back to main window', async ({ page, context }) => {
  await openInternetConfigInMainWindow(page);

  const profilePage = await openDetachedTrafficProfile(context, async () => {
    await page.getByRole('button', { name: /Explore More/i }).click();
  });

  expect(profilePage.url()).toContain('mode=traffic-profile');
  await expect(profilePage.getByText('Internet Connection Profile').first()).toBeVisible();

  await expect(async () => {
    const state = await mainStore(page);
    expect(state.isInternetProfileModalOpen).toBe(true);
    expect(state.isInternetProfileModalDetached).toBe(true);
    expect(state.internetProfileTargetId).toBeTruthy();
  }).toPass({ timeout: 5000 });
  await expect(page.locator('dialog').filter({ hasText: 'Internet Connection Profile' })).toHaveCount(0);

  await profilePage.getByTestId('attach-traffic-profile-btn').click();

  await expect(async () => {
    const state = await mainStore(page);
    expect(state.isInternetProfileModalDetached).toBe(false);
    expect(state.isInternetProfileModalOpen).toBe(true);
  }).toPass({ timeout: 5000 });
  await expect(page.locator('dialog').filter({ hasText: 'Internet Connection Profile' })).toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId('traffic-profile-detach-btn')).toBeVisible();
  await expect(page.getByTestId('traffic-profile-simulation-controls')).toBeVisible();

  if (!profilePage.isClosed()) await profilePage.close();
});

test('detached Traffic Profile playback controls drive the main window simulation', async ({ page, context }) => {
  await openInternetConfigInMainWindow(page);
  const profilePage = await openDetachedTrafficProfile(context, async () => {
    await page.getByRole('button', { name: /Explore More/i }).click();
  });

  const controls = profilePage.getByTestId('traffic-profile-simulation-controls');
  await expect(controls).toBeVisible({ timeout: 5000 });

  const playButton = controls.getByRole('button', { name: /play/i });
  await expect(playButton).toBeEnabled();
  await playButton.click();

  await expect(async () => {
    expect((await mainStore(page)).isSimulating).toBe(true);
  }).toPass({ timeout: 5000 });

  const pauseButton = controls.getByRole('button', { name: /pause/i });
  await expect(pauseButton).toBeVisible({ timeout: 5000 });
  await pauseButton.click();

  await expect(async () => {
    const state = await mainStore(page);
    expect(state.isSimulating).toBe(false);
    expect(state.isPaused).toBe(true);
  }).toPass({ timeout: 5000 });

  const resumeButton = controls.getByRole('button', { name: /resume/i });
  await expect(resumeButton).toBeVisible({ timeout: 5000 });

  await controls.getByRole('button', { name: /stop/i }).click();
  await expect(async () => {
    const state = await mainStore(page);
    expect(state.isSimulating).toBe(false);
    expect(state.isPaused).toBe(false);
  }).toPass({ timeout: 5000 });

  await expect(controls.getByRole('button', { name: /play/i })).toBeVisible({ timeout: 5000 });

  if (!profilePage.isClosed()) await profilePage.close();
});

test('closes detached Traffic Profile and resets modal state', async ({ page, context }) => {
  await openInternetConfigInMainWindow(page);

  const profilePage = await openDetachedTrafficProfile(context, async () => {
    await page.getByRole('button', { name: /Explore More/i }).click();
  });

  await expect(async () => {
    expect((await mainStore(page)).isInternetProfileModalDetached).toBe(true);
  }).toPass({ timeout: 5000 });

  await profilePage.getByTestId('close-traffic-profile-window-btn').click();

  await expect(async () => {
    const state = await mainStore(page);
    expect(state.isInternetProfileModalOpen).toBe(false);
    expect(state.isInternetProfileModalDetached).toBe(false);
    expect(state.internetProfileTargetId).toBeNull();
  }).toPass({ timeout: 5000 });
  await expect(page.locator('dialog').filter({ hasText: 'Internet Connection Profile' })).toHaveCount(0);

  if (!profilePage.isClosed()) await profilePage.close();
});

test('opens browser popup at half the active screen height', async ({ page, context }) => {
  await page.addInitScript(() => {
    const originalOpen = globalThis.open.bind(globalThis);
    (globalThis as any).__trafficOpenArgs = null;
    globalThis.open = ((url?: string | URL, target?: string, features?: string) => {
      (globalThis as any).__trafficOpenArgs = {
        url: String(url),
        target: String(target),
        features: String(features ?? ''),
      };
      return originalOpen(url, target, features);
    }) as typeof globalThis.open;
  });

  await openInternetConfigInMainWindow(page);
  const popupPromise = context.waitForEvent('page', { timeout: 3000 }).catch(() => null);
  await page.getByRole('button', { name: /Explore More/i }).click();
  const profilePage = await popupPromise;

  const args = await page.evaluate(() => (globalThis as any).__trafficOpenArgs);
  expect(args?.url).toContain('mode=traffic-profile');
  const screenMetrics = await page.evaluate(() => ({
    height: globalThis.screen.height,
    availHeight: globalThis.screen.availHeight,
  }));
  const expectedHeight = Math.max(
    1,
    Math.min(screenMetrics.availHeight || screenMetrics.height, Math.round(screenMetrics.height / 2))
  );
  expect(args?.features).toContain(`height=${expectedHeight}`);

  if (profilePage) {
    await profilePage.waitForLoadState('load');
    await expect(profilePage.getByTestId('traffic-profile-modal-detached')).toBeVisible({ timeout: 5000 });
    if (!profilePage.isClosed()) await profilePage.close();
  }
});

test('detached Traffic Profile syncs node data updates back to the main window', async ({ page, context }) => {
  await openInternetConfigInMainWindow(page);
  const mainTarget = await page.evaluate(async () => {
    const { useFlowStore } = await import('/src/store/index.ts');
    const internet = useFlowStore.getState().nodes.find((n: any) => n.type === 'Internet');
    return internet?.id ?? null;
  });
  expect(mainTarget).toBeTruthy();

  const profilePage = await openDetachedTrafficProfile(context, async () => {
    await page.getByRole('button', { name: /Explore More/i }).click();
  });

  await expect(profilePage.getByText('Internet Connection Profile').first()).toBeVisible();
  const applyButton = profilePage.getByRole('button', { name: /^Apply$/ }).first();
  await expect(applyButton).toBeVisible({ timeout: 5000 });
  await applyButton.click();

  await expect(async () => {
    const state = await mainStore(page);
    const node = state.nodes.find((n: any) => String(n.id) === String(mainTarget));
    expect(node?.data?.connectionProfile || node?.data?.activeProfileName).toBeTruthy();
  }).toPass({ timeout: 5000 });

  if (!profilePage.isClosed()) await profilePage.close();
});

test('detached Traffic tab optional weight include applies weight profile to the main node', async ({ page, context }) => {
  await openInternetConfigInMainWindow(page);
  const mainTarget = await page.evaluate(async () => {
    const { useFlowStore } = await import('/src/store/index.ts');
    const internet = useFlowStore.getState().nodes.find((n: any) => n.type === 'Internet');
    return internet?.id ?? null;
  });
  expect(mainTarget).toBeTruthy();

  const profilePage = await openDetachedTrafficProfile(context, async () => {
    await page.getByRole('button', { name: /Explore More/i }).click();
  });

  const weightSelect = profilePage.getByTestId('traffic-weight-include-select');
  await expect(weightSelect).toBeVisible({ timeout: 5000 });
  await weightSelect.selectOption('Upload Heavy');

  await expect(async () => {
    const state = await mainStore(page);
    const node = state.nodes.find((n: any) => String(n.id) === String(mainTarget));
    expect(node?.data?.trafficWeightProfile?.name).toBe('Upload Heavy');
  }).toPass({ timeout: 5000 });

  if (!profilePage.isClosed()) await profilePage.close();
});
