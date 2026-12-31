import { expect, type Page } from '@playwright/test';
import { SAMPLE_PASSWORD } from '../scripts/sampleData';

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

export async function signIn(page: Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(SAMPLE_PASSWORD);
  await button(page, 'Sign in').click();
  await expect(page.getByRole('heading', { name: 'Pity across your games' })).toBeVisible();
}
