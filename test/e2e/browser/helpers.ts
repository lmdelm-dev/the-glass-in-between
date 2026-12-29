// Shared helpers for browser E2E tests.
//
// Each helper navigates through the boot flow of The Glass In Between client:
//   1. Page loads, content warning modal appears.
//   2. Accept the warning -> join form appears.
//   3. Click "Create character" -> character maker opens.
//   4. Fill name, click "Save character" -> game joins and UI appears.
//
// All helpers operate on a Playwright `page` and return promises so callers
// can await UI transitions.
import { expect, Page } from '@playwright/test';

const BOOT_ERROR_PATTERNS = [
  // Expected WebSocket connection errors while the server starts up.
  /WebSocket connection to 'ws:\/\/localhost:3000/,
  /connection error: websocket error/,
];

/** Attach console/page error listeners that collect unexpected errors only. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const isBootError = BOOT_ERROR_PATTERNS.some((p) => p.test(msg.text()));
      if (!isBootError) errors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    const isBootError = BOOT_ERROR_PATTERNS.some((p) => p.test(err.message));
    if (!isBootError) errors.push(err.message);
  });
  return errors;
}

const SELECTORS = {
  // Content warning
  cwOverlay: '#cw-overlay',
  cwModal: '#cw-modal',
  cwAccept: '#cw-accept',

  // Join form
  joinBtn: '#join-btn',

  // Character maker
  cmPanel: '#cm-panel',
  cmName: '#cm-name',
  cmClaim: '#cm-claim',
  cmSave: '#cm-save',
  cmClose: '#cm-close',
  cmCancel: '#cm-cancel',

  // Game shell
  canvas: '#canvas',
  connecting: '#connecting',
  uiContainer: '#ui',

  // Chat panel
  chatPanel: '#chat-panel',
  chatTabRoom: '[data-ch="room"]',
  chatTabCircle: '[data-ch="circle"]',
  chatTabWhisper: '[data-ch="whisper"]',
  chatInput: '#chat-input',
  chatSend: '#chat-send',
  chatList: '#chat-list',

  // Task panel
  taskPanel: '#task-panel',
  taskCard: '.task-card',
  taskSubmit: 'button[data-action="submit"]',

  // Exit button
  exitButton: '#cw-exit',

  // Ending screen
  endingReveal: '#ending-reveal',
  endingClose: '#ending-close',
};

/** Wait for the content warning modal to appear, then accept it. */
export async function acceptContentWarning(page: Page): Promise<void> {
  await expect(page.locator(SELECTORS.cwOverlay)).toBeVisible({ timeout: 15000 });
  await expect(page.locator(SELECTORS.cwModal)).toContainText('Content Warning');
  await expect(page.locator(SELECTORS.cwModal)).toContainText('Deception');
  await expect(page.locator(SELECTORS.cwModal)).toContainText('Betrayal');
  await expect(page.locator(SELECTORS.cwModal)).toContainText('Isolation');
  await expect(page.locator(SELECTORS.cwModal)).toContainText('Institutional control');
  // Click accept using evaluate to bypass Playwright's viewport/clipping check.
  await page.evaluate(() => {
    const btn = document.getElementById('cw-accept');
    if (btn) btn.click();
  });
  await expect(page.locator(SELECTORS.cwOverlay)).toBeHidden();
}

/** Open the join form and click "Create character" to open the character maker. */
export async function openCharacterMaker(page: Page): Promise<void> {
  await expect(page.locator(SELECTORS.joinBtn)).toBeVisible({ timeout: 15000 });
  await page.locator(SELECTORS.joinBtn).click();
  await expect(page.locator(SELECTORS.cmPanel)).toBeVisible();
}

/** Fill in the character name, save, then confirm in the finish overlay. */
export async function saveCharacter(page: Page, name = 'E2E Participant'): Promise<void> {
  await page.locator(SELECTORS.cmName).fill(name);
  await page.locator(SELECTORS.cmSave).click();
  // The finish overlay shows the exported PNG preview with a Finish button.
  await expect(page.locator('#cm-finish-btn')).toBeVisible();
  await page.locator('#cm-finish-btn').click();
  // Character maker closes and the game boot completes: canvas is present,
  // connecting banner fades once the socket connects.
  await expect(page.locator(SELECTORS.cmPanel)).toBeHidden();
  await expect(page.locator(SELECTORS.canvas)).toBeVisible();
}

/** Full join flow: accept warning, open maker, save character, enter game. */
export async function joinGame(page: Page, name = 'E2E Participant'): Promise<void> {
  await acceptContentWarning(page);
  await openCharacterMaker(page);
  await saveCharacter(page, name);
}

/** Wait for the chat panel to be visible and populated with the player. */
export async function waitForChatPanel(page: Page): Promise<void> {
  await expect(page.locator(SELECTORS.chatPanel)).toBeVisible({ timeout: 20000 });
  await expect(page.locator(SELECTORS.chatTabRoom)).toBeVisible();
  await expect(page.locator(SELECTORS.chatInput)).toBeVisible();
  await expect(page.locator(SELECTORS.chatSend)).toBeVisible();
}

/** Wait for the task panel to be visible (only appears when tasks are active). */
export async function waitForTaskPanel(page: Page): Promise<void> {
  await expect(page.locator(SELECTORS.taskPanel)).toBeVisible({ timeout: 25000 });
}

/** Wait for the exit button to be visible. */
export async function waitForExitButton(page: Page): Promise<void> {
  await expect(page.locator(SELECTORS.exitButton)).toBeVisible({ timeout: 20000 });
}
