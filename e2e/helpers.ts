import type { Page } from '@playwright/test';

export const MODULE_IDS = ['bandits', 'mdps', 'dp', 'mc', 'td', 'planning', 'fa', 'triad', 'traces', 'pg'] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

/** Deep-link into a module and switch to the labs tab, waiting for the lazy chunk. */
export async function openLabs(page: Page, moduleId: ModuleId) {
  await page.goto(`/#/module/${moduleId}`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /interactive labs/i }).click();
  // The lab chunk is loaded on demand; wait for the fallback to disappear.
  await page.getByText('Loading lab…').first().waitFor({ state: 'hidden' }).catch(() => {});
}

export async function openModule(page: Page, moduleId: ModuleId) {
  await page.goto(`/#/module/${moduleId}`, { waitUntil: 'networkidle' });
}

/**
 * Resolves a CSS custom property to the `rgb(...)` string `getComputedStyle` reports for a colour,
 * so tests compare against the live token instead of a transcribed literal.
 *
 * The focus-ring tests used to hard-code rgb(0, 212, 255). That passed for exactly as long as the
 * palette held still, and broke the moment it changed — the same drift that stale README counts and
 * uncited figures in prose used to have, both of which are now derived from source for the same
 * reason. A hard-coded value here tests the palette; the token tests the rule.
 */
export async function resolveToken(page: Page, token: string): Promise<string> {
  return page.evaluate(name => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  }, token);
}

/**
 * Scope a lab by the heading in its figure frame. Several labs live on one tab, and more than one
 * shows a "t = N" counter or a "Step →" button, so unscoped locators pick the wrong widget — a
 * mistake worth designing out of the helpers.
 */
export function lab(page: Page, headingText: string | RegExp) {
  return page
    .locator('figure.lab-figure')
    .filter({ has: page.getByRole('heading', { name: headingText }) })
    .first();
}
