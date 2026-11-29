import { test, expect } from '@playwright/test';
import { prijaviSe, UREDNIK } from './pomocno.js';
import { napuniBazu } from './priprema.js';

// Testovi stvaraju račune pa kreću od čiste baze, i iz terminala i iz VS Code ekstenzije
test.beforeAll(napuniBazu);

// Ispunjava obrazac registracije i šalje ga
const registriraj = async (page, { ime, email, lozinka, lozinkaPonovo = lozinka }) => {
    await page.goto('index.php?stranica=registracija');
    await page.getByLabel('Ime').fill(ime);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Lozinka', { exact: true }).fill(lozinka);
    await page.getByLabel('Ponovi lozinku').fill(lozinkaPonovo);
    await page.locator('.obrazac-kartica__gumb').click();
};

test.describe('Registracija', () => {
    test('S valjanim podacima stvara račun s ulogom korisnika', async ({ page }) => {
        await registriraj(page, { ime: 'Nova Korisnica', email: 'nova@mjestopis.test', lozinka: 'Lozinka123' });

        await expect(page).toHaveURL(/stranica=prijava/);
        await expect(page.locator('.poruka--uspjeh')).toHaveText('Račun je napravljen. Sada se možeš prijaviti.');

        // Novim računom se može prijaviti, a uloga je uvijek „Registrirani korisnik”
        await prijaviSe(page, 'nova@mjestopis.test', 'Lozinka123');
        await expect(page.locator('.racun__korisnik')).toContainText('Nova Korisnica');
        await page.goto('index.php?stranica=profil');
        await expect(page.locator('.vrh__opis')).toContainText('Registrirani korisnik');
    });

    test('S praznim obrascem javlja greške uz polja', async ({ page }) => {
        await registriraj(page, { ime: '', email: '', lozinka: '' });

        await expect(page).toHaveURL(/stranica=registracija/);
        await expect(page.locator('#ime-greska')).toHaveText('Upiši ime.');
        await expect(page.locator('#email-greska')).toHaveText('Upiši email.');
        await expect(page.locator('#lozinka-greska')).toHaveText('Lozinka mora imati najmanje 8 znakova.');
        await expect(page.getByLabel('Ime')).toHaveClass(/polje__unos--greska/);
    });

    test('S nevaljanim emailom, kratkom i neponovljenom lozinkom ne stvara račun', async ({ page }) => {
        await registriraj(page, { ime: 'Ivo', email: 'ivo.mjestopis.test', lozinka: 'kratka', lozinkaPonovo: 'druga' });

        await expect(page).toHaveURL(/stranica=registracija/);
        await expect(page.locator('#email-greska')).toHaveText('Email nije ispravan.');
        await expect(page.locator('#lozinka-greska')).toHaveText('Lozinka mora imati najmanje 8 znakova.');
        await expect(page.locator('#lozinka_ponovo-greska')).toHaveText('Lozinke se ne podudaraju.');
        await expect(page.locator('#ime-greska')).toHaveCount(0);

        // Upisano ime i email ostaju u obrascu, a lozinke se ne vraćaju
        await expect(page.getByLabel('Ime')).toHaveValue('Ivo');
        await expect(page.getByLabel('Email')).toHaveValue('ivo.mjestopis.test');
        await expect(page.getByLabel('Lozinka', { exact: true })).toHaveValue('');
    });

    test('S već postojećim emailom javlja da račun postoji', async ({ page }) => {
        await registriraj(page, { ime: 'Drugi Ivan', email: UREDNIK, lozinka: 'Lozinka123' });

        await expect(page).toHaveURL(/stranica=registracija/);
        await expect(page.locator('#email-greska')).toHaveText('Račun s tim emailom već postoji.');
    });

    test('S postojećim emailom upisanim velikim slovima javlja da račun postoji', async ({ page }) => {
        await registriraj(page, { ime: 'Drugi Ivan', email: UREDNIK.toUpperCase(), lozinka: 'Lozinka123' });

        await expect(page.locator('#email-greska')).toHaveText('Račun s tim emailom već postoji.');
    });
});
