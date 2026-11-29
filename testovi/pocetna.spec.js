import { test, expect } from '@playwright/test';

test('Početna stranica se otvara', async ({ page }) => {
    const odgovor = await page.goto('index.php');

    expect(odgovor.status()).toBe(200);
    await expect(page).toHaveTitle(/Mjestopis/);
    await expect(page.locator('.racun')).toContainText('Prijava');
    await expect(page.locator('.izbornik')).not.toContainText('Administracija');
});
