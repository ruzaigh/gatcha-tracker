/** Uses the admin account, which has the same sample pity, so the Log pulls tests can't change it. */
import { expect, test } from '@playwright/test';
import { button, signIn } from './helpers';

test.beforeEach(({ page }) => signIn(page, 'admin@example.com'));

test('starts on the pool closest to its limit, and switches game', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('2 pulls until soft pity');
  await expect(page.getByText('Character event. 72 of 90, next 5★ is a 50/50.')).toBeVisible();
  const sheet = page.getByRole('img', { name: /^Pull sheet: 72 of 90 used/ });
  expect(await sheet.locator('span').count()).toBe(90);
  // 10 dots per row.
  expect(await sheet.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(10);

  await button(page, 'NIKKE').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('56 tickets until an exchange');
  await button(page, /Zenless Zone Zero.*57 \/ 90/).click();
  await expect(page.getByText('57 of 90, next S-Rank is guaranteed featured')).toBeVisible();
});

test('lists pity by how close it is, and the banners that end first', async ({ page }) => {
  const rows = page.locator('section', { hasText: 'Pity across your games' }).getByRole('listitem');
  await expect(rows.locator('b')).toHaveText(
    ['Honkai: Star Rail', 'NIKKE', 'Zenless Zone Zero', 'Honkai: Star Rail', 'Wuthering Waves']);
  await expect(rows.nth(2)).toContainText('Guaranteed');
  await expect(rows.nth(2)).toContainText('Hard pity in 33');

  const ending = page.locator('section', { hasText: 'Ending soon' }).getByRole('listitem');
  await expect(ending).toHaveCount(4);
  await expect(ending.first()).toContainText(/1\s*day/);
  await expect(ending.first()).toContainText('your time');
});

test('log a pull from a pool, then undo it here', async ({ page }) => {
  await button(page, 'Wuthering Waves').first().click();
  await page.getByRole('main').getByRole('link', { name: 'Log pulls' }).click();
  await expect(page.getByText('Wuthering Waves. Pity 8, 50/50')).toBeVisible();
  await button(page, 'Save 10 pulls').click();
  await expect(page.getByText('Saved. Pity is now 18')).toBeVisible();

  await page.getByRole('link', { name: 'Close' }).click();
  await expect(page.getByText(/10 pulls on Wuthering Waves, Character event, today at .* No 5★\./)).toBeVisible();
  await expect(button(page, /Wuthering Waves.*18 \/ 80/)).toBeVisible();
  await button(page, 'Undo').click();
  await expect(button(page, /Wuthering Waves.*8 \/ 80/)).toBeVisible();
  await expect(page.getByText('Last logged')).toBeHidden();
});

test('correct pity, with impossible values refused', async ({ page }) => {
  await button(page, 'Correct pity').click();
  const count = page.getByLabel('Pulls since your last 5★');
  await count.fill('90');
  await button(page, 'Save').click();
  await expect(count).toHaveJSProperty('validity.rangeOverflow', true);

  await count.fill('80');
  await page.getByLabel('Next 5★ is guaranteed featured').check();
  await button(page, 'Save').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('10 pulls until hard pity');

  await button(page, 'Correct pity').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('fits a small phone, with tap targets of at least 44px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const control of await page.locator('button:visible, a:visible').all()) {
    expect((await control.boundingBox())!.height, await control.innerText()).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
