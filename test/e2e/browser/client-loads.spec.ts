// Browser E2E: client loads.
//
// Verifies that the game client loads at http://localhost:8080:
//   - Page loads and shows a title
//   - Canvas element is present
//   - No unexpected JS errors
//
import { test, expect } from '@playwright/test';
import { collectErrors } from './helpers';

test('client loads and shows canvas + connecting banner', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/', { waitUntil: 'domcontentloaded' });

  expect(await page.title()).not.toBe('');

  // Canvas is the root rendering surface.
  await expect(page.locator('#canvas')).toBeVisible();

  // Connecting banner may be visible briefly while the socket connects,
  // then disappears once connected. Wait for it to be hidden.
  await expect(page.locator('#connecting')).toBeHidden({ timeout: 15000 });

  // Give pending console messages a moment to arrive, then assert no errors.
  await page.waitForTimeout(500);
  expect(errors).toHaveLength(0);
});
