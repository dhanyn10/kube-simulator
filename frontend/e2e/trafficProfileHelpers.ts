import { expect } from '@playwright/test';

export const E2E_BASE_URL = 'http://127.0.0.1:3000';

/**
 * Opens the detached Traffic Profile window through the real UI trigger.
 * In the browser/dev mock the gateway resolves without a native popup, so the
 * test opens `?mode=traffic-profile` manually in the same browser context and
 * relies on BroadcastChannel state sync (same as detached sidebar tests).
 */
export async function openDetachedTrafficProfile(
  context: any,
  trigger: () => Promise<void>
): Promise<any> {
  const pagePromise = context.waitForEvent('page', { timeout: 1500 }).catch(() => null);
  await trigger();
  const popped = await pagePromise;
  if (popped) {
    await popped.waitForLoadState('load');
    await popped.getByTestId('traffic-profile-modal-detached').waitFor({ state: 'visible', timeout: 5000 });
    return popped;
  }

  const detached = await context.newPage();
  await detached.goto(`${E2E_BASE_URL}/?mode=traffic-profile`, { waitUntil: 'load' });
  await expect(detached.getByTestId('traffic-profile-modal-detached')).toBeVisible({ timeout: 5000 });
  return detached;
}

/** Adds an Internet node and opens its configuration panel in the main window. */
export async function openInternetConfigInMainWindow(page: any): Promise<void> {
  await page.goto(`${E2E_BASE_URL}/`);
  await page.waitForSelector('#sidebar-components', { state: 'visible', timeout: 15000 });
  await page.locator('.sidebar-section-toggle-btn', { hasText: 'Others' }).click();
  await page.locator('#sidebar-item-Internet').click();
  const nodeCard = page.locator('.react-flow__node').filter({ hasText: 'Internet' }).first();
  await nodeCard.waitFor({ state: 'visible', timeout: 10000 });
  await nodeCard.hover();
  await nodeCard.locator('button').filter({ has: page.locator('svg.lucide-settings') }).first().click({ force: true });
  await expect(page.getByRole('button', { name: /Explore More/i })).toBeVisible({ timeout: 5000 });
}
