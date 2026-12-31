import { expect, test, type Page } from '@playwright/test';
import { SAMPLE_INVITE } from '../scripts/sampleData';
import { button, signIn } from './helpers';

const dot = (page: Page, position: number) => button(page, new RegExp(`^Pull ${position},`));

async function openLogPulls(page: Page) {
  await signIn(page, 'player@example.com');
  await page.getByRole('navigation').getByRole('link', { name: 'Log pulls' }).click();
  await expect(page.getByRole('heading', { name: 'Log pulls' })).toBeVisible();
}

test('register, get the invite code wrong, then join', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Email').fill(`new-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('password123');
  await button(page, 'Create an account').click();

  await page.getByLabel('Your name').fill('<b>Robin</b>');
  await page.getByLabel('Invite code').fill('this-is-the-wrong-invite-code');
  await button(page, 'Join').click();
  await expect(page.getByRole('alert')).toContainText("invite code isn't right");

  await page.getByLabel('Invite code').fill(SAMPLE_INVITE);
  await button(page, 'Join').click();
  await expect(page.getByRole('heading', { name: '74 pulls until soft pity' })).toBeVisible();
  await expect(page.getByText('each pool shows up here')).toBeVisible();
});

test('a wrong password is explained', async ({ page }) => {
  await page.goto('/log');
  await page.getByLabel('Email').fill('player@example.com');
  await page.getByLabel('Password').fill('not-my-password');
  await button(page, 'Sign in').click();
  await expect(page.getByRole('alert')).toContainText("don't match an account");
});

test('log a 10-pull with a 5★, then undo it', async ({ page }) => {
  await openLogPulls(page);
  await expect(page.getByText('Honkai: Star Rail. Pity 72, 50/50')).toBeVisible();
  await expect(page.getByText('Pity will be 82')).toBeVisible();

  await dot(page, 4).click();
  await expect(button(page, 'Choose who you got')).toBeDisabled();
  await button(page, 'Welt').click();
  await expect(page.getByText('Pity will be 6')).toBeVisible();
  await expect(page.getByText('You lost the 50/50. The next 5★ is guaranteed featured.')).toBeVisible();

  await button(page, 'Save 10 pulls').click();
  await expect(page.getByText('Saved. Pity is now 6')).toBeVisible();

  await button(page, 'Log more pulls').click();
  await expect(page.getByText('Pity 6, guaranteed')).toBeVisible();

  // The guarantee leaves one possible answer, so it's already chosen.
  await dot(page, 1).click();
  await expect(button(page, 'Acheron (featured)')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Save 10 pulls').click();
  await expect(page.getByText('Saved. Pity is now 9')).toBeVisible();
  await button(page, 'Undo').click();
  await expect(page.getByText('Pity 6, guaranteed')).toBeVisible();

  // Undo reached the database, and the undone entry is still there to correct.
  await page.reload();
  await expect(page.getByText('Pity 6, guaranteed')).toBeVisible();
  await expect(dot(page, 1)).toHaveAttribute('aria-pressed', 'true');

  // A saved entry isn't offered again.
  await button(page, 'Save 10 pulls').click();
  await expect(page.getByText('Saved. Pity is now 9')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Pity 9, 50/50')).toBeVisible();
  await expect(dot(page, 1)).toHaveAttribute('aria-pressed', 'false');
});

test('offline keeps the entry, even through a reload', async ({ page, context }) => {
  await openLogPulls(page);
  await page.getByLabel('Banner or pool').selectOption({ label: 'Miyabi banner' });
  await expect(page.getByText('Pity 57, guaranteed')).toBeVisible();
  await button(page, '1 pull').click();

  await context.setOffline(true);
  await expect(page.getByText("You're offline.")).toBeVisible();
  await button(page, 'Save 1 pull').click();
  await expect(page.getByRole('alert')).toContainText('Your entry is still here');

  await context.setOffline(false);
  await page.reload();
  await expect(page.getByText('Pity will be 58')).toBeVisible();
  await button(page, 'Save 1 pull').click();
  await expect(page.getByText('Saved. Pity is now 58')).toBeVisible();
});

test('two devices: the second sees the new pity before saving', async ({ page, browser }) => {
  await openLogPulls(page);
  const other = await (await browser.newContext()).newPage();
  await openLogPulls(other);
  for (const device of [page, other]) {
    await device.getByLabel('Banner or pool').selectOption({ label: 'Jinhsi banner' });
    await button(device, '1 pull').click();
    await expect(device.getByText('Pity will be 9')).toBeVisible();
  }
  await button(page, 'Save 1 pull').click();
  await expect(page.getByText('Saved. Pity is now 9')).toBeVisible();
  await button(other, 'Save 1 pull').click();
  await expect(other.getByRole('alert')).toContainText('changed somewhere else');
  await expect(other.getByText('Pity will be 10')).toBeVisible();
});

test('every tap target is at least 44px and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openLogPulls(page);
  await dot(page, 3).click();
  await expect(page.getByRole('heading', { name: 'Who was it?' })).toBeVisible();
  for (const control of await page.locator('button, select, input, a').all()) {
    const box = (await control.boundingBox())!;
    expect(box.height, await control.innerText()).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
