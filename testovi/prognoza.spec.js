import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { napuniBazu } from './priprema.js';

// Testovi mijenjaju predmemoriju prognoze pa kreću od čiste baze
test.beforeAll(napuniBazu);

// Lokacije iz baza/testni_podaci.sql
const SPLIT = { lokacija: 4, naziv: 'Dioklecijanova palača', grad: 'Split', grad_id: 474 };
const ZAGREB = { lokacija: 7, naziv: 'Muzej prekinutih veza', grad: 'Zagreb', grad_id: 556 };
const BOL = { lokacija: 3, naziv: 'Zlatni rat', grad: 'Bol', grad_id: 436 };

// Adresa na serveru s testnim načinom prognoze (playwright.config.js): 'greska' je na portu za 1 većem od glavnog, a 'neispravno' za 2
const naServeru = (baseURL, nacin, putanja) => {
    const adresa = new URL(putanja, baseURL);
    adresa.port = String(Number(adresa.port) + (nacin === 'greska' ? 1 : 2));
    return adresa.href;
};

// Log grešaka aplikacije i ono što je u njega upisano nakon zadanog trenutka
const LOG = 'zapisi/greske.log';
const velicinaLoga = () => (existsSync(LOG) ? statSync(LOG).size : 0);
const noviZapisiLoga = (od) => readFileSync(LOG).subarray(od).toString('utf8');

// Odjeljak „Prognoza” na stranici lokacije
const prognoza = (page) => page.locator('.odjeljak', { has: page.getByRole('heading', { name: 'Prognoza' }) });

test.describe('Nedostupnost vanjskog API-ja (OpenMeteo)', () => {
    test('Kad servis ne odgovara, stranica radi bez prognoze, a greška ide u log', async ({ page, baseURL }) => {
        const log = velicinaLoga();

        const odgovor = await page.goto(naServeru(baseURL, 'greska', `index.php?stranica=lokacija&id=${SPLIT.lokacija}`));

        // Ostatak stranice se prikazuje normalno
        expect(odgovor.status()).toBe(200);
        await expect(page.locator('.vrh__naslov')).toHaveText(SPLIT.naziv);

        await expect(prognoza(page)).toContainText('Testni način prognoze: glumi se OpenMeteo servis koji ne odgovara');
        await expect(prognoza(page)).toContainText('Prognoza trenutno nije dostupna.');
        await expect(prognoza(page).locator('.prognoza-kartica')).toHaveCount(0);

        expect(noviZapisiLoga(log)).toContain(
            `[TESTNI NAČIN greska] Prognoza za ${SPLIT.grad} (id ${SPLIT.grad_id}): zahtjev nije uspio (servis ne odgovara)`,
        );
    });

    test('Kad servis ne odgovara, prikazuje se zadnja uspješno dohvaćena prognoza', async ({ page, baseURL }) => {
        // Zadnje uspješno dohvaćanje bilo je prije dva sata
        execFileSync('php', ['testovi/prognoza-predmemorija.php', String(ZAGREB.grad_id)], {
            env: { ...process.env, BAZA_NAZIV: 'mjestopis_test' },
        });

        await page.goto(naServeru(baseURL, 'greska', `index.php?stranica=lokacija&id=${ZAGREB.lokacija}`));

        await expect(prognoza(page)).toContainText('Prognoza se trenutno ne može osvježiti, prikazani su zadnji podaci.');
        await expect(prognoza(page).locator('.prognoza-kartica')).toHaveCount(7);
        await expect(prognoza(page).locator('.prognoza-kartica').first()).toContainText('Danas');
        await expect(prognoza(page).locator('.prognoza-kartica').first()).toContainText('Vedro');
    });

    test('Kad servis vrati odgovor bez očekivanih polja, prognoza se ne prikazuje, a razlog ide u log', async ({ page, baseURL }) => {
        const log = velicinaLoga();

        const odgovor = await page.goto(naServeru(baseURL, 'neispravno', `index.php?stranica=lokacija&id=${BOL.lokacija}`));

        expect(odgovor.status()).toBe(200);
        await expect(page.locator('.vrh__naslov')).toHaveText(BOL.naziv);
        await expect(prognoza(page)).toContainText('Testni način prognoze: OpenMeteo odgovor bez očekivanih polja');
        await expect(prognoza(page)).toContainText('Prognoza trenutno nije dostupna.');

        expect(noviZapisiLoga(log)).toContain(
            `[TESTNI NAČIN neispravno] Prognoza za ${BOL.grad} (id ${BOL.grad_id}): odgovor nema očekivanu strukturu`,
        );
    });
});
