import { readdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { prijaviSe, UREDNIK } from './pomocno.js';
import { napuniBazu } from './priprema.js';

// Testovi spremaju vijesti sa slikom pa kreću od čiste baze
test.beforeAll(napuniBazu);

// Mapa u koju aplikacija sprema slike
const brojPrenesenih = () => readdirSync('prijenosi').length;

// Ispravna PNG slika 1 × 1 piksel
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// Ispunjava obrazac nove vijesti ispravnim podacima, dodaje datoteku i šalje ga.
// Slika se provjerava tek kad su ostala polja ispravna.
const posaljiVijestSDatotekom = async (page, naslov, datoteka) => {
    await page.goto('index.php?stranica=admin-vijest');
    await page.getByLabel('Naslov').fill(naslov);
    await page.getByLabel('Sažetak').fill('Vijest za provjeru prijenosa slike.');
    await page.getByLabel('Kategorija').selectOption({ label: 'Turizam' });
    await page.locator('.ql-editor').fill('Sadržaj vijesti.');
    await page.locator('#slika').setInputFiles(datoteka);
    await page.locator('.obrazac-kartica__gumb').click();
};

const greskaSlike = (page) => page.locator('.polje', { has: page.locator('#slika') }).locator('.polje__greska');
const redak = (page, naslov) => page.locator('.tablica tbody tr', { hasText: naslov });

test.describe('Prijenos datoteke', () => {
    test.beforeEach(async ({ page }) => {
        await prijaviSe(page, UREDNIK);
    });

    for (const { opis, datoteka, poruka } of [
        {
            opis: 'PHP skripta preimenovana u .jpg',
            // Preglednik šalje vrstu image/jpeg, ali aplikacija vrstu čita iz sadržaja datoteke
            datoteka: { name: 'slika.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<?php echo "napad"; ?>') },
            poruka: 'Dopuštene su samo slike JPEG, PNG i WebP.',
        },
        {
            opis: 'tekstualna datoteka',
            datoteka: { name: 'popis.txt', mimeType: 'text/plain', buffer: Buffer.from('Ovo nije slika.') },
            poruka: 'Dopuštene su samo slike JPEG, PNG i WebP.',
        },
        {
            opis: 'GIF slika (vrsta koja nije dopuštena)',
            datoteka: { name: 'animacija.gif', mimeType: 'image/gif', buffer: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') },
            poruka: 'Dopuštene su samo slike JPEG, PNG i WebP.',
        },
        {
            opis: 'oštećena slika (početak JPEG-a, a dalje ništa)',
            datoteka: { name: 'ostecena.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]) },
            poruka: 'Datoteka nije ispravna slika.',
        },
        {
            opis: 'slika veća od 5 MB',
            datoteka: { name: 'velika.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]) },
            poruka: 'Slika može imati najviše 5 MB.',
        },
    ]) {
        test(`Odbija se ${opis}`, async ({ page }) => {
            const prije = brojPrenesenih();
            const naslov = `Prijenos: ${opis}`;

            await posaljiVijestSDatotekom(page, naslov, datoteka);

            await expect(greskaSlike(page)).toHaveText(poruka);
            await expect(page.locator('#slika')).toHaveClass(/polje__unos--greska/);

            // Ostala polja ostaju upisana, vijest nije spremljena i u mapi prijenosi/ nema nove datoteke
            await expect(page.getByLabel('Naslov')).toHaveValue(naslov);
            await page.goto('index.php?stranica=admin-vijesti');
            await expect(redak(page, naslov)).toHaveCount(0);
            expect(brojPrenesenih()).toBe(prije);
        });
    }

    test('Ispravna PNG slika se prenosi i briše zajedno s vijesti', async ({ page }) => {
        const prije = brojPrenesenih();
        const naslov = 'Prijenos: ispravna PNG slika';

        await posaljiVijestSDatotekom(page, naslov, { name: 'tocka.png', mimeType: 'image/png', buffer: PNG });

        await expect(page.locator('.poruka--uspjeh')).toHaveText(`Vijest „${naslov}” je spremljena kao nacrt.`);
        expect(brojPrenesenih()).toBe(prije + 1);

        await redak(page, naslov).getByRole('link', { name: 'Uredi' }).click();
        await expect(page.locator('.polje__slika')).toBeVisible();
        await expect(page.getByText('Trenutna slika: tocka.png')).toBeVisible();

        // Brisanjem vijesti briše se i datoteka slike
        await page.goto('index.php?stranica=admin-vijesti');
        await redak(page, naslov).getByRole('link', { name: 'Obriši' }).click();
        await page.getByRole('button', { name: 'Obriši' }).click();
        await expect(page.locator('.poruka--uspjeh')).toHaveText(`Vijest „${naslov}” je obrisana.`);
        expect(brojPrenesenih()).toBe(prije);
    });
});
