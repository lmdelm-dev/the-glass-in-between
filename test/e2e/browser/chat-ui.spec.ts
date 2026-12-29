// Browser E2E: chat UI.
//
// Verifies the chat panel after joining a game:
//   - Chat panel appears with room/circle/whisper tabs
//   - Room tab is active by default
//   - Chat input and send button are present
//   - Sending a message adds it to the message list
//
import { test, expect } from '@playwright/test';
import { collectErrors, joinGame, waitForChatPanel } from './helpers';

test('chat panel appears and can send a room message', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await joinGame(page, 'Chat Tester');

  await waitForChatPanel(page);

  // Wait for socket to be connected before sending messages.
  await expect(page.locator('#connecting')).toBeHidden();

  const panel = page.locator('#chat-panel');

  // Channel tabs are present.
  await expect(page.locator('[data-ch="room"]')).toBeVisible();
  await expect(page.locator('[data-ch="circle"]')).toBeVisible();
  await expect(page.locator('[data-ch="whisper"]')).toBeVisible();

  // Room tab is active by default (inline style shows active background).
  await expect(page.locator('[data-ch="room"]')).toHaveAttribute('style', /245,\s*166,\s*35/);

  // Input and send button.
  const input = page.locator('#chat-input');
  const send = page.locator('#chat-send');
  await expect(input).toBeVisible();
  await expect(send).toBeVisible();

  // Type and send a room message.
  await input.fill('Hello from the E2E test');
  await send.click();
  // Give the server a moment to echo the message back.
  await page.waitForTimeout(1000);
  // Message appears in the chat list.
  await expect(page.locator('#chat-list')).toContainText('Hello from the E2E test', { timeout: 10000 });
  await expect(page.locator('#chat-list')).toContainText('Chat Tester');

  // Input is cleared after send.
  await expect(input).toHaveValue('');

  // Give pending console messages a moment to arrive.
  await page.waitForTimeout(500);

  expect(errors).toHaveLength(0);
});
