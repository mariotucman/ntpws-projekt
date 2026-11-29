import { test, expect } from '@playwright/test';
import { prijaviSe, UREDNIK } from './pomocno.js';
import { napuniBazu } from './priprema.js';

// Testovi stvaraju, mijenjaju i brišu vijesti pa kreću od čiste baze
test.beforeAll(napuniBazu);

const NASLOV = 'Otvorena nova biciklistička staza uz Dravu';
const NOVI_NASLOV = 'Otvorena biciklistička staza uz Dravu od Osijeka do Bilja';

// Sadržaj se upisuje u Quill editor, a polje sadrzaj je tada skriveno
const upisiSadrzaj = async (page, tekst) => {
    await page.locator('.ql-editor').fill(tekst);
};

// Redak vijesti u tablici administracije
const redak = (page, naslov) => page.locator('.tablica tbody tr', { hasText: naslov });

test.describe('Uređivanje vijesti', () => {
    test.beforeEach(async ({ page }) => {
        await prijaviSe(page, UREDNIK);
    });

    test('Prazan obrazac javlja greške uz polja i ne sprema vijest', async ({ page }) => {
        await page.goto('index.php?stranica=admin-vijest');
        await page.locator('.obrazac-kartica__gumb').click();

        await expect(page.locator('#naslov-greska')).toHaveText('Upiši naslov vijesti.');
        await expect(page.locator('#sazetak-greska')).toHaveText('Upiši sažetak vijesti.');
        await expect(page.locator('#kategorija-greska')).toHaveText('Odaberi kategoriju.');
        await expect(page.locator('#sadrzaj-greska')).toHaveText('Upiši sadržaj vijesti.');
        await expect(page).toHaveURL(/stranica=admin-vijest$/);
    });

    test('Urednik stvara, uređuje, objavljuje i briše vijest', async ({ page }) => {
        let id;

        await test.step('Stvaranje nacrta', async () => {
            await page.goto('index.php?stranica=admin-vijest');
            await page.getByLabel('Naslov').fill(NASLOV);
            await page.getByLabel('Sažetak').fill('Staza duga 12 km povezuje Osijek i Bilje.');
            await page.getByLabel('Kategorija').selectOption({ label: 'Turizam' });
            await upisiSadrzaj(page, 'Nova staza vodi nasipom uz Dravu.');
            await page.getByLabel('Status').selectOption('nacrt');
            await page.locator('.obrazac-kartica__gumb').click();

            await expect(page).toHaveURL(/stranica=admin-vijesti/);
            await expect(page.locator('.poruka--uspjeh')).toHaveText(`Vijest „${NASLOV}” je spremljena kao nacrt.`);
            await expect(redak(page, NASLOV)).toContainText('Nacrt');
            await expect(redak(page, NASLOV)).toContainText('Ivan Urednik');

            const uredi = await redak(page, NASLOV).getByRole('link', { name: 'Uredi' }).getAttribute('href');
            id = new URL(uredi, page.url()).searchParams.get('id');
        });

        await test.step('Nacrt se ne vidi javno', async () => {
            await page.goto('index.php?stranica=vijesti');
            await expect(page.locator('.vijest-kartica__naslov', { hasText: NASLOV })).toHaveCount(0);

            const odgovor = await page.goto(`index.php?stranica=vijest&id=${id}`);
            expect(odgovor.status()).toBe(404);
        });

        await test.step('Uređivanje', async () => {
            await page.goto(`index.php?stranica=admin-vijest&id=${id}`);
            await expect(page.getByLabel('Naslov')).toHaveValue(NASLOV);

            await page.getByLabel('Naslov').fill(NOVI_NASLOV);
            await upisiSadrzaj(page, 'Nova staza vodi nasipom uz Dravu, a uz nju su klupe i odmorišta.');
            await page.locator('.obrazac-kartica__gumb').click();

            await expect(page.locator('.poruka--uspjeh')).toHaveText(`Vijest „${NOVI_NASLOV}” je spremljena kao nacrt.`);
            await expect(redak(page, NOVI_NASLOV)).toHaveCount(1);
            await expect(redak(page, NASLOV)).toHaveCount(0);
        });

        await test.step('Objavljivanje', async () => {
            await page.goto(`index.php?stranica=admin-vijest&id=${id}`);
            await page.getByLabel('Status').selectOption('objavljeno');
            await page.locator('.obrazac-kartica__gumb').click();

            await expect(page.locator('.poruka--uspjeh')).toHaveText(`Vijest „${NOVI_NASLOV}” je objavljena.`);
            await expect(redak(page, NOVI_NASLOV)).toContainText('Objavljeno');

            // Objavljena vijest vidi se na javnom popisu i na svojoj stranici
            await page.goto('index.php?stranica=vijesti');
            await expect(page.locator('.vijest-kartica__naslov', { hasText: NOVI_NASLOV })).toBeVisible();

            const odgovor = await page.goto(`index.php?stranica=vijest&id=${id}`);
            expect(odgovor.status()).toBe(200);
            await expect(page.locator('.vrh__naslov')).toHaveText(NOVI_NASLOV);
            await expect(page.locator('.vijest__sadrzaj')).toContainText('klupe i odmorišta');
        });

        await test.step('Brisanje', async () => {
            await page.goto('index.php?stranica=admin-vijesti');
            await redak(page, NOVI_NASLOV).getByRole('link', { name: 'Obriši' }).click();

            // Prije brisanja traži se potvrda
            await expect(page.locator('.obrazac-kartica')).toContainText(`Želiš li obrisati vijest „${NOVI_NASLOV}”?`);
            await page.getByRole('button', { name: 'Obriši' }).click();

            await expect(page.locator('.poruka--uspjeh')).toHaveText(`Vijest „${NOVI_NASLOV}” je obrisana.`);
            await expect(redak(page, NOVI_NASLOV)).toHaveCount(0);

            const odgovor = await page.goto(`index.php?stranica=vijest&id=${id}`);
            expect(odgovor.status()).toBe(404);
        });
    });
});
