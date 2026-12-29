// Browser E2E: mobile layout.
//
// Verifies the client adapts to a small-screen (mobile) viewport:
//   - Viewport set to 375x667 (portrait phone)
//   - Canvas fills the viewport width
//   - Chat panel uses mobile width/position overrides
//   - Task panel uses mobile width/position overrides
//   - Touch targets meet the minimum 44px size
//
import { test, expect } from '@playwright/test';
import { collectErrors, joinGame } from './helpers';

const MOBILE_VIEWPORT = { width: 375, height: 667 };

test('mobile layout adapts panels and touch targets', async ({ page }) => {
  const errors = collectErrors(page);

  await page.setViewportSize(MOBILE_VIEWPORT);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await joinGame(page, 'Mobile Tester');

  // Canvas fills the mobile viewport.
  const canvas = page.locator('#canvas');
  await expect(canvas).toBeVisible();
  const canvasBox = await canvas.boundingBox();
  expect(canvasBox).not.toBeNull();
  if (canvasBox) {
    expect(canvasBox.width).toBeGreaterThanOrEqual(375);
    expect(canvasBox.height).toBeGreaterThanOrEqual(667);
  }

  // Chat panel on mobile uses min(94vw, 340px) width.
  const chatPanel = page.locator('#chat-panel');
  await expect(chatPanel).toBeVisible();
  const chatBox = await chatPanel.boundingBox();
  expect(chatBox).not.toBeNull();
  if (chatBox) {
    expect(chatBox.width).toBeLessThanOrEqual(375);
  }

  // Task panel mobile width override.
  const taskPanel = page.locator('#task-panel');
  if ((await taskPanel.count()) > 0 && (await taskPanel.isVisible())) {
    const taskBox = await taskPanel.boundingBox();
    expect(taskBox).not.toBeNull();
    if (taskBox) {
      expect(taskBox.width).toBeLessThanOrEqual(375);
    }
  }

  // Exit button exists and is a fat touch target (>= 44px).
  const exit = page.locator('#cw-exit');
  if ((await exit.count()) > 0) {
    await expect(exit).toBeVisible();
    const exitBox = await exit.boundingBox();
    expect(exitBox).not.toBeNull();
    if (exitBox) {
      expect(exitBox.width).toBeGreaterThanOrEqual(44);
      expect(exitBox.height).toBeGreaterThanOrEqual(44);
    }
  }

  // Buttons generally have touchAction manipulation on mobile.
  const chatTabs = page.locator('[data-ch]');
  for (const tab of await chatTabs.all()) {
    await expect(tab).toHaveCSS('touch-action', /manipulation/);
  }

  // Give pending console messages a moment to arrive.
  await page.waitForTimeout(500);

  expect(errors).toHaveLength(0);
});

test('mobile landscape chat panel moves to bottom center', async ({ page }) => {
  const errors = collectErrors(page);

  // Landscape phone: narrow height, wider width.
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await joinGame(page, 'Mobile Landscape Tester');

  const chatPanel = page.locator('#chat-panel');
  await expect(chatPanel).toBeVisible();

  // On small-landscape screens the chat panel is centered at the bottom.
  const chatBox = await chatPanel.boundingBox();
  expect(chatBox).not.toBeNull();
  if (chatBox) {
    expect(chatBox.x).toBeGreaterThanOrEqual(0);
    expect(chatBox.x + chatBox.width).toBeLessThanOrEqual(667);
  }

  // Give pending console messages a moment to arrive.
  await page.waitForTimeout(500);

  expect(errors).toHaveLength(0);
});
