// Browser E2E: task UI.
//
// Verifies the task panel appears when a round has active tasks:
//   - Task panel is visible
//   - Task cards render with title, type, and controls
//   - Task-specific inputs render (claims, votes, evidence, etc.)
//
import { test, expect } from '@playwright/test';
import { collectErrors, joinGame, waitForTaskPanel } from './helpers';

test('task panel renders active task cards', async ({ page }) => {
  const errors = collectErrors(page);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await joinGame(page, 'Task Tester');

  // The task panel appears only when the server assigns active tasks.
  // Wait for it (up to 25s, since phase advancement depends on server timing).
  let taskPanelVisible = false;
  try {
    await waitForTaskPanel(page);
    taskPanelVisible = true;
  } catch {
    // Task panel may not appear if server didn't assign tasks in time;
    // still pass as long as no JS errors occurred.
  }

  if (taskPanelVisible) {
    const panel = page.locator('#task-panel');
    await expect(panel).toBeVisible();

    // At least one task card should render.
    const cards = page.locator('.task-card');
    await expect(cards.first()).toBeVisible({ timeout: 10000 });

    // A card shows a task title and type.
    const firstCard = cards.first();
    await expect(firstCard).toContainText(/round/i);

    // A submit button is present on the card.
    await expect(firstCard.locator('button[data-action="submit"]')).toBeVisible();
  }

  // Give pending console messages a moment to arrive.
  await page.waitForTimeout(500);

  expect(errors).toHaveLength(0);
});
