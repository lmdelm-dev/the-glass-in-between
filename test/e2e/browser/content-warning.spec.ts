// Browser E2E: content warning modal.
//
// Verifies that the blocking content warning modal appears before play:
//   - Modal with "Content Warning" heading is visible
//   - Themes are listed (deception, betrayal, isolation, institutional control)
//   - "I understand" button exists and dismisses the modal
//   - After dismissal, the join form appears
//
import { test, expect } from '@playwright/test';
import { acceptContentWarning, collectErrors } from './helpers';

test('content warning modal appears, lists themes, and can be accepted', async ({
  page,
}) => {
  const errors = collectErrors(page);

  await page.goto('/', { waitUntil: 'domcontentloaded' });

  // Modal is blocking and visible immediately.
  await expect(page.locator('#cw-overlay')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#cw-modal')).toBeVisible();

  const modal = page.locator('#cw-modal');

  // Heading.
  await expect(modal.locator('#cw-eyes')).toHaveText('Content Warning');
  await expect(modal.locator('#cw-kicker')).toContainText('The Glass In Between');

  // Themes are all present in the modal body.
  await expect(modal).toContainText('Deception');
  await expect(modal).toContainText('Betrayal');
  await expect(modal).toContainText('Isolation');
  await expect(modal).toContainText('Institutional control');

  // Exit hint is present.
  await expect(modal).toContainText('Leave the Institute');

  // Accept button exists and is visible.
  const accept = page.locator('#cw-accept');
  await expect(accept).toBeVisible();
  await expect(accept).toHaveText('I understand');

  // Clicking accept closes the modal and reveals the join form.
  await acceptContentWarning(page);

  // Give pending console messages a moment to arrive.
  await page.waitForTimeout(500);

  // No unexpected JS errors.
  expect(errors).toHaveLength(0);
});
