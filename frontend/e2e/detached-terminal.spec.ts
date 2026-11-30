import { test, expect } from '@playwright/test';

const base = 'http://127.0.0.1:3000';

async function mainStore(page: any): Promise<any> {
  return page.evaluate(async () => {
    const { useFlowStore } = await import('/src/store/index.ts');
    return useFlowStore.getState();
  });
}

async function openTerminal(page: any): Promise<void> {
  await page.evaluate(async () => {
    const { useFlowStore } = await import('/src/store/index.ts');
    useFlowStore.getState().setTerminalOpen(true);
  });
  await expect(page.getByTestId('terminal-detach-btn')).toBeVisible();
}

test('detaches the terminal and attaches it back to the main window', async ({ page, context }) => {
  await page.goto(base + '/');
  await page.waitForSelector('#sidebar-components', { state: 'visible', timeout: 15000 });
  await openTerminal(page);

  const pagePromise = context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
  await page.getByTestId('terminal-detach-btn').click();
  const popped = await pagePromise;

  const detached = popped ?? (await context.newPage());
  if (!popped) {
    await detached.goto(base + '/?mode=terminal', { waitUntil: 'load' });
  }
  await detached.waitForLoadState('load');

  await expect(detached.getByTestId('attach-terminal-btn')).toBeVisible();
  await expect(detached.getByTestId('terminal-container')).toBeVisible();
  await expect(async () => {
    expect((await mainStore(page)).isTerminalDetached).toBe(true);
  }).toPass({ timeout: 5000 });
  await expect(page.getByTestId('terminal-container')).toHaveCount(0);

  // Admin password entry must be masked in the detached window too.
  const input = detached.getByTestId('terminal-cli-input');
  await input.fill('kubesim admin');
  await input.press('Enter');
  await expect(input).toHaveAttribute('type', 'password');
  await expect(input).toHaveAttribute('placeholder', /input hidden/);

  await detached.getByTestId('attach-terminal-btn').click();
  await expect(async () => {
    expect((await mainStore(page)).isTerminalDetached).toBe(false);
  }).toPass({ timeout: 5000 });
  await expect(page.getByTestId('terminal-container')).toBeVisible();
});
