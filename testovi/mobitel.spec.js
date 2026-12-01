import { test, expect } from '@playwright/test';
import { prijaviSe, UREDNIK } from './pomocno.js';

// Mobitel širine 375 px (npr. iPhone SE) s dodirom
test.use({
    viewport: { width: 375, height: 667 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
});

// Stranica nije šira od zaslona, odnosno nema vodoravnog pomicanja
const ocekujBezVodoravnogPomicanja = async (page) => {
    const { sirinaStranice, sirinaZaslona } = await page.evaluate(() => ({
        sirinaStranice: document.documentElement.scrollWidth,
        sirinaZaslona: document.documentElement.clientWidth,
    }));

    expect(sirinaStranice).toBeLessThanOrEqual(sirinaZaslona);
};

test.describe('Prikaz na mobitelu (375 px)', () => {
    for (const [naziv, adresa] of [
        ['početna', 'index.php'],
        ['lokacije', 'index.php?stranica=lokacije'],
        ['lokacija', 'index.php?stranica=lokacija&id=1'],
        ['događanja', 'index.php?stranica=dogadanja'],
        ['vijesti', 'index.php?stranica=vijesti'],
        ['vijest', 'index.php?stranica=vijest&id=1'],
        ['registracija', 'index.php?stranica=registracija'],
    ]) {
        test(`Stranica ${naziv} stane u širinu zaslona`, async ({ page }) => {
            await page.goto(adresa);

            await ocekujBezVodoravnogPomicanja(page);
        });
    }

    test('Izbornik je skriven iza gumba i otvara se dodirom', async ({ page }) => {
        await page.goto('index.php');
        const gumb = page.locator('.zaglavlje__gumb');
        const izbornik = page.locator('.izbornik');

        await expect(gumb).toBeVisible();
        await expect(izbornik).toBeHidden();

        await gumb.tap();
        await expect(izbornik).toBeVisible();
        await expect(page.locator('.racun')).toBeVisible();
        await ocekujBezVodoravnogPomicanja(page);

        await izbornik.getByRole('link', { name: 'Vijesti' }).tap();
        await expect(page).toHaveURL(/stranica=vijesti/);
        await expect(izbornik).toBeHidden();
    });

    test('Tipka Escape zatvara otvoreni izbornik', async ({ page }) => {
        await page.goto('index.php');
        await page.locator('.zaglavlje__gumb').tap();
        await expect(page.locator('.izbornik')).toBeVisible();

        await page.keyboard.press('Escape');

        await expect(page.locator('.izbornik')).toBeHidden();
    });

    test('Prijava kroz mobilni izbornik radi', async ({ page }) => {
        await page.goto('index.php');
        await page.locator('.zaglavlje__gumb').tap();
        await page.locator('.racun').getByRole('link', { name: 'Prijava' }).tap();

        await expect(page).toHaveURL(/stranica=prijava/);
        await ocekujBezVodoravnogPomicanja(page);
    });

    test('Administracija stane u širinu zaslona, a tablica se pomiče unutar svog okvira', async ({ page }) => {
        await prijaviSe(page, UREDNIK);

        await page.goto('index.php?stranica=admin-vijesti');
        await ocekujBezVodoravnogPomicanja(page);
        await expect(page.locator('.tablica-omotac')).toHaveCSS('overflow-x', 'auto');

        await page.goto('index.php?stranica=admin-vijest');
        await ocekujBezVodoravnogPomicanja(page);
    });
});
