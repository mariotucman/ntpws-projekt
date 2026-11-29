import { test, expect } from '@playwright/test';
import { LOZINKA, KORISNIK } from './pomocno.js';

// Ispunjava obrazac prijave i šalje ga
const prijava = async (page, email, lozinka) => {
    await page.goto('index.php?stranica=prijava');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Lozinka').fill(lozinka);
    await page.locator('.obrazac-kartica__gumb').click();
};

test.describe('Prijava', () => {
    test('S ispravnom lozinkom prijavljuje korisnika', async ({ page }) => {
        await prijava(page, KORISNIK, LOZINKA);

        await expect(page).toHaveURL(/index\.php$/);
        await expect(page.locator('.poruka--uspjeh')).toHaveText('Dobro došao, Marko Turist!');
        await expect(page.locator('.racun__korisnik')).toContainText('Marko Turist');
        await expect(page.locator('.izbornik')).toContainText('Moj plan');
    });

    test('S pogrešnom lozinkom ne prijavljuje korisnika', async ({ page }) => {
        await prijava(page, KORISNIK, 'PogresnaLozinka1');

        await expect(page).toHaveURL(/stranica=prijava/);
        await expect(page.locator('.poruka--greska')).toHaveText('Pogrešan email ili lozinka.');
        await expect(page.locator('.racun__korisnik')).toHaveCount(0);

        // Email ostaje upisan, a lozinka se ne vraća
        await expect(page.getByLabel('Email')).toHaveValue(KORISNIK);
        await expect(page.getByLabel('Lozinka')).toHaveValue('');
    });

    test('S nepostojećim emailom daje istu poruku kao pogrešna lozinka', async ({ page }) => {
        await prijava(page, 'nitko@mjestopis.test', LOZINKA);

        await expect(page.locator('.poruka--greska')).toHaveText('Pogrešan email ili lozinka.');
        await expect(page.locator('.racun__korisnik')).toHaveCount(0);
    });

    test('Deaktiviranog korisnika ne prijavljuje ni s ispravnom lozinkom', async ({ page }) => {
        await prijava(page, 'neaktivan@mjestopis.test', LOZINKA);

        await expect(page.locator('.poruka--greska')).toHaveText('Ovaj račun je deaktiviran.');
        await expect(page.locator('.racun__korisnik')).toHaveCount(0);
    });

    test('Odjava vraća posjetitelja na početnu bez prijave', async ({ page }) => {
        await prijava(page, KORISNIK, LOZINKA);
        await page.locator('.racun__gumb', { hasText: 'Odjava' }).click();

        await expect(page.locator('.poruka--uspjeh')).toHaveText('Odjavljen si.');
        await expect(page.locator('.racun')).toContainText('Prijava');

        // Stranica za prijavljene ponovno traži prijavu
        await page.goto('index.php?stranica=profil');
        await expect(page).toHaveURL(/stranica=prijava/);
    });
});
