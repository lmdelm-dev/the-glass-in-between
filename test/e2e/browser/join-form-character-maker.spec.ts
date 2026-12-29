// Browser E2E: join form + character maker.
//
// Verifies the onboarding flow after the content warning:
//   - Join form appears with "Create character" button
//   - Clicking opens the character maker panel
//   - Character maker has name input, claim textarea, palette, canvas
//   - Saving a character closes the maker and starts the game
//
import { test, expect } from '@playwright/test';
import {
  acceptContentWarning,
  collectErrors,
  openCharacterMaker,
  saveCharacter,
} from './helpers';

test('join form and character maker flow completes', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/', { waitUntil: 'domcontentloaded' });

  await acceptContentWarning(page);

  // Join form is visible after accepting the warning.
  const joinBtn = page.locator('#join-btn');
  await expect(joinBtn).toBeVisible();
  await expect(joinBtn).toHaveText('Create character');

  // Opening the maker.
  await openCharacterMaker(page);

  const panel = page.locator('#cm-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('#cm-title')).toHaveText('Character Maker');

  // Maker inputs and controls are present.
  await expect(page.locator('#cm-name')).toBeVisible();
  await expect(page.locator('#cm-claim')).toBeVisible();
  await expect(page.locator('#cm-canvas')).toBeVisible();
  await expect(page.locator('#cm-preview')).toBeVisible();
  await expect(page.locator('#cm-palettebar')).toBeVisible();
  await expect(page.locator('#cm-templatbar')).toBeVisible();

  // Palette swatches are present (7 drawable colors).
  const swatches = page.locator('.cm-swatch');
  await expect(swatches).toHaveCount(7);

  // Tool buttons are present.
  await expect(page.locator('[data-cm="tool"]')).toHaveCount(4);

  // Size buttons 16x16 and 32x32.
  await expect(page.locator('[data-cm="size"]')).toHaveCount(2);

  // Save a character with a name.
  await saveCharacter(page, 'E2E Tester');

  // Canvas becomes visible once the game loop starts.
  await expect(page.locator('#canvas')).toBeVisible();

  // Connecting banner should fade once socket connects.
  await expect(page.locator('#connecting')).toBeHidden({ timeout: 15000 });

  // Give pending console messages a moment to arrive.
  await page.waitForTimeout(500);

  expect(errors).toHaveLength(0);
});
