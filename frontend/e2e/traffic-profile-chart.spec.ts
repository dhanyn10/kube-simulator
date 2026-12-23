import { test, expect } from '@playwright/test';
import {
  openDetachedTrafficProfile,
  openInternetConfigInMainWindow,
} from './trafficProfileHelpers';

async function openProfileDetails(context: any, page: any): Promise<any> {
  await openInternetConfigInMainWindow(page);
  const profilePage = await openDetachedTrafficProfile(context, async () => {
    await page.getByRole('button', { name: /Explore More/i }).click();
  });
  await profilePage.getByRole('button', { name: /^Details$/ }).first().click();
  await expect(profilePage.getByTestId('interactive-chart-canvas-overlay')).toBeVisible({
    timeout: 5000,
  });
  return profilePage;
}

async function mainStore(page: any): Promise<any> {
  return page.evaluate(async () => {
    const { useFlowStore } = await import('/src/store/index.ts');
    return useFlowStore.getState();
  });
}

test('detached chart supports hover, keyboard editing, drag editing, and apply sync', async ({ page, context }) => {
  const profilePage = await openProfileDetails(context, page);
  const overlay = profilePage.getByTestId('interactive-chart-canvas-overlay');
  const box = await overlay.boundingBox();
  expect(box).toBeTruthy();
  if (!box) return;

  // Hover near the top of the overlay (away from point touch targets) and wait for rAF coalescing.
  await profilePage.mouse.move(box.x + box.width * 0.5, box.y + 2);
  const indicator = profilePage.getByTestId('interactive-hover-minute-indicator');
  await expect(indicator).toBeVisible();

  await profilePage.mouse.move(box.x + box.width * 0.25, box.y + 2);
  await expect(indicator).toBeVisible();

  // Moving outside the overlay clears the hover indicator.
  await profilePage.mouse.move(2, 2);
  await expect(indicator).toHaveCount(0);

  // Keyboard selection and value adjustment.
  await overlay.focus();
  expect(await overlay.evaluate((el) => document.activeElement === el)).toBe(true);
  await profilePage.keyboard.press('ArrowRight');
  await expect(indicator).toBeVisible();
  const beforeText = await indicator.textContent();
  await profilePage.keyboard.press('ArrowUp');
  await expect(indicator).not.toHaveText(beforeText ?? '');

  // Drag a data point vertically to edit the profile curve.
  const points = profilePage.locator('circle.cursor-ns-resize');
  const pointCount = await points.count();
  expect(pointCount).toBeGreaterThan(2);
  const targetPoint = points.nth(Math.floor(pointCount / 2));
  const pointBox = await targetPoint.boundingBox();
  expect(pointBox).toBeTruthy();
  if (!pointBox) return;

  await profilePage.mouse.move(pointBox.x + pointBox.width / 2, pointBox.y + pointBox.height / 2);
  await profilePage.mouse.down();
  await profilePage.mouse.move(
    pointBox.x + pointBox.width / 2,
    pointBox.y + pointBox.height / 2 - 24,
    { steps: 4 }
  );
  await profilePage.mouse.up();

  // Manual auto-save persists the edited profile and broadcasts it to the main window.
  await profilePage.getByTestId('auto-save-btn').click();
  await expect(profilePage.getByTestId('auto-save-btn')).toContainText('Auto Saved', {
    timeout: 5000,
  });

  const saveApplyButton = profilePage.getByRole('button', { name: /Save & Apply Profile/i });
  await expect(saveApplyButton).toBeVisible();
  await saveApplyButton.click();

  await expect(async () => {
    const state = await mainStore(page);
    const internet = state.nodes.find((node: any) => node.type === 'Internet');
    expect(internet?.data?.connectionProfile).toBeTruthy();
    expect(internet?.data?.activeProfileName).toBe(internet?.data?.connectionProfile?.name);
    expect(String(internet?.data?.connectionProfile?.name)).toMatch(/^custom-/);
  }).toPass({ timeout: 5000 });

  if (!profilePage.isClosed()) await profilePage.close();
});

test('detached interactive chart visual regression snapshot', async ({ page, context }) => {
  const profilePage = await openProfileDetails(context, page);
  const chart = profilePage.locator('svg[aria-label$="interactive traffic profile chart"]');
  await expect(chart).toBeVisible();
  await profilePage.mouse.move(2, 2);
  await profilePage.evaluate(() => document.fonts.ready);

  await expect(chart).toHaveScreenshot('traffic-profile-interactive-chart.png', {
    animations: 'disabled',
  });

  if (!profilePage.isClosed()) await profilePage.close();
});
