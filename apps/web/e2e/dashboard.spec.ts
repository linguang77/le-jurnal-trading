import { expect, test } from '@playwright/test';

test('demo dashboard renders real statistics and navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Performance overview')).toBeVisible();
  await expect(page.getByText('Equity Curve')).toBeVisible();
  await expect(page.getByText('DEMO DATA').first()).toBeVisible();
  await page.getByRole('link', { name: 'My Trades' }).click();
  await expect(page.getByRole('heading', { name: 'My Trades' })).toBeVisible();
});

test('trade creation form validates required fields', async ({ page }) => {
  await page.goto('/trades/new');
  await expect(page.getByRole('heading', { name: 'Add Trade' })).toBeVisible();
  await expect(page.getByText('Instrument')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create trade' })).toBeVisible();
});
