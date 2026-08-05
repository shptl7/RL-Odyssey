import type { Page } from '@playwright/test';

export const MODULE_IDS = ['bandits', 'mdps', 'dp', 'mc', 'td', 'planning', 'fa', 'triad', 'traces', 'pg'] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

/** Deep-link into a module and switch to the labs tab, waiting for the lazy chunk. */
export async function openLabs(page: Page, moduleId: ModuleId) {
  await page.goto(`/#/module/${moduleId}`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /Interactive Labs/ }).click();
  // The lab chunk is loaded on demand; wait for the fallback to disappear.
  await page.getByText('Loading lab…').first().waitFor({ state: 'hidden' }).catch(() => {});
}

export async function openModule(page: Page, moduleId: ModuleId) {
  await page.goto(`/#/module/${moduleId}`, { waitUntil: 'networkidle' });
}

/**
 * Scope a lab by the heading above it. Several labs live on one tab, and more than one shows a
 * "t = N" counter or a "Step →" button, so unscoped locators pick the wrong widget — a mistake
 * worth designing out of the helpers.
 */
export function lab(page: Page, headingText: string | RegExp) {
  return page
    .locator('div.glass-card')
    .filter({ has: page.getByRole('heading', { name: headingText }) })
    .first();
}
