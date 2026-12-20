import { expect, test } from '@playwright/test';

test('creates a trade and sees it in the journal', async ({ page }) => {
  await page.goto('/trades/new');
  await page.getByLabel('Instrument').fill('EURUSD');
  await page.getByLabel('Entry price').fill('1.1000');
  await page.getByLabel('Stop loss').fill('1.0950');
  await page.getByLabel('Take profit').fill('1.1100');
  await page.getByLabel('Exit price').fill('1.1080');
  await page.getByLabel('Lot size').fill('0.25');
  await page.getByRole('button', { name: 'Create trade' }).click();
  await expect(page.getByText('Trade created')).toBeVisible();
  await expect(page.getByText('Financial breakdown')).toBeVisible();
  await page.goto('/trades');
  await page.getByPlaceholder('Search instrument, strategy, notes…').fill('EURUSD');
  await expect(page.getByRole('link', { name: 'EURUSD' }).first()).toBeVisible();
});

test('import screen exposes the template and validation preview', async ({ page }) => {
  await page.goto('/import');
  await expect(page.getByRole('button', { name: 'Excel template' })).toBeVisible();
  await expect(page.getByText('Step 1 — Upload file')).toBeVisible();
});

test('AI analyst generates an evidence-based report from demo records', async ({ page }) => {
  await page.goto('/ai');
  await page.getByRole('button', { name: 'Generate report' }).click();
  await expect(page.getByText('Summary — monthly')).toBeVisible({ timeout: 30000 });
  await expect(page.getByText('Confidence & data provenance')).toBeVisible();
});

test('reports export CSV and Excel', async ({ page }) => {
  await page.goto('/reports');
  const csv = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV' }).click();
  expect((await csv).suggestedFilename()).toContain('.csv');
  const xlsx = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel' }).click();
  expect((await xlsx).suggestedFilename()).toContain('.xlsx');
});
