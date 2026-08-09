import { chromium } from '@playwright/test';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1350, height: 940 } });
await p.goto('http://localhost:4173/#/module/td');
await p.waitForTimeout(1200);
// End-mark on the theory tab.
const mark = p.locator('.end-mark');
console.log('end-marks on theory tab:', await mark.count());
await mark.first().scrollIntoViewIfNeeded();
await p.waitForTimeout(300);
await p.locator('.t-prose section').last().screenshot({ path: 'endmark.png' });
// List of figures on the labs tab.
await p.getByRole('tab', { name: /interactive labs/i }).click();
await p.waitForTimeout(900);
const list = p.locator('nav[aria-labelledby="figures-title"]');
await list.scrollIntoViewIfNeeded();
await p.waitForTimeout(300);
await list.screenshot({ path: 'figlist.png' });
await b.close();
