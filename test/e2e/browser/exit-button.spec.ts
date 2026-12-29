// Browser E2E: exit button.
//
// Verifies the persistent "Leave the Institute" exit button:
//   - Button is visible after joining a game
//   - Clicking it disconnects and returns to the join form
//   - Content warning reappears on return to boot flow
//
import { test, expect } from '@playwright/test';
import { collectErrors, joinGame, waitForExitButton } from './helpers';

test('exit button returns player to join form', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await joinGame(page, 'Exit Tester');

  // Exit button is visible in the top-right corner.
  await waitForExitButton(page);
  const exit = page.locator('#cw-exit');
  await expect(exit).toHaveText('Leave the Institute');

  // Clicking exit returns to the join form (content warning reappears).
  await exit.click();

  // Back at the boot flow: content warning is shown again.
  await expect(page.locator('#cw-overlay')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#cw-accept')).toBeVisible();

  // Give pending console messages a moment to arrive.
  await page.waitForTimeout(500);

  expect(errors).toHaveLength(0);
});
