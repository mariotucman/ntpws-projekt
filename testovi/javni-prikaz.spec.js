import { test, expect } from '@playwright/test';
import { prijaviSe, apiPrijava, UREDNIK } from './pomocno.js';
import { napuniBazu } from './priprema.js';

// Testovi ovise o neobjavljenim zapisima iz testnih podataka pa kreću od čiste baze
test.beforeAll(napuniBazu);

// Zapisi iz baza/testni_podaci.sql koji se ne smiju vidjeti javno
const NACRT_VIJESTI = 6; // „Nacrt: najava zimskog kupanja na Bačvicama”, autor Ivan Urednik
const ZAKAZANA_VIJEST = 7; // „Zakazano: Festa svetog Vlaha 2027.”, objava u budućnosti
const SKRIVENA_LOKACIJA = 11; // „Crkva svete Eufemije”
const SKRIVENO_DOGADANJE = 27; // „Proljetni sajam cvijeća”
const NEPOSTOJECI_ID = 99999;

// Pojam koji se ne nalazi ni u jednom naslovu, sažetku ni opisu
const BEZ_REZULTATA = 'xyzzyqwerty';

// Stranica je odgovorila s 404 i prikazala stranicu „Stranica nije pronađena”
const ocekujNijePronadeno = async (page, adresa) => {
    const odgovor = await page.goto(adresa);

    expect(odgovor.status()).toBe(404);
    await expect(page.locator('.vrh__naslov')).toHaveText('Stranica nije pronađena');
};

test.describe('Neobjavljeni sadržaj', () => {
    test('Nacrt vijesti se ne vidi na stranici ni na popisu', async ({ page }) => {
        await ocekujNijePronadeno(page, `index.php?stranica=vijest&id=${NACRT_VIJESTI}`);

        await page.goto('index.php?stranica=vijesti');
        await expect(page.locator('.vijest-kartica__naslov', { hasText: 'Nacrt: najava zimskog kupanja' })).toHaveCount(0);
    });

    test('Zakazana vijest se ne vidi prije datuma objave', async ({ page }) => {
        await ocekujNijePronadeno(page, `index.php?stranica=vijest&id=${ZAKAZANA_VIJEST}`);

        await page.goto('index.php?stranica=vijesti');
        await expect(page.locator('.vijest-kartica__naslov', { hasText: 'Festa svetog Vlaha' })).toHaveCount(0);
    });

    test('API ne vraća neobjavljenu vijest bez prijave', async ({ request }) => {
        for (const id of [NACRT_VIJESTI, ZAKAZANA_VIJEST]) {
            const odgovor = await request.get(`api.php/v1/vijesti/${id}`);

            // Isti odgovor kao za vijest koja ne postoji, da se ne otkrije da nacrt postoji
            expect(odgovor.status()).toBe(404);
            expect(await odgovor.json()).toEqual({ greska: { status: 404, poruka: 'Vijest ne postoji.' } });
        }

        const popis = await request.get('api.php/v1/vijesti?po_stranici=50');
        const naslovi = (await popis.json()).podaci.map((vijest) => vijest.naslov);
        expect(naslovi).not.toContain('Nacrt: najava zimskog kupanja na Bačvicama');
        expect(naslovi).not.toContain('Zakazano: Festa svetog Vlaha 2027.');
    });

    test('Autor kroz API vidi svoj nacrt', async ({ request }) => {
        const zaglavlja = await apiPrijava(request, UREDNIK);

        const odgovor = await request.get(`api.php/v1/vijesti/${NACRT_VIJESTI}`, { headers: zaglavlja });

        expect(odgovor.status()).toBe(200);
        expect((await odgovor.json()).podaci.status).toBe('nacrt');
    });

    test('Skrivena lokacija i skriveno događanje se ne vide javno', async ({ page }) => {
        await ocekujNijePronadeno(page, `index.php?stranica=lokacija&id=${SKRIVENA_LOKACIJA}`);
        await ocekujNijePronadeno(page, `index.php?stranica=dogadanje&id=${SKRIVENO_DOGADANJE}`);
    });
});

test.describe('Pretraga bez pronađenih rezultata', () => {
    test('Pretraga vijesti kroz obrazac javlja da nema rezultata', async ({ page }) => {
        await page.goto('index.php?stranica=vijesti');
        await expect(page.locator('.vijest-kartica').first()).toBeVisible();

        // S JavaScriptom obrazac rezultate dohvaća iz API-ja (js/vijesti.js) bez ponovnog učitavanja stranice
        const odgovorApija = page.waitForResponse((odgovor) => odgovor.url().includes('api.php/v1/vijesti?'));
        await page.getByLabel('Pretraga').fill(BEZ_REZULTATA);
        await page.getByRole('button', { name: 'Prikaži' }).click();
        expect((await odgovorApija).status()).toBe(200);

        await expect(page.locator('.poruka--prazno')).toHaveText('Nema objavljenih vijesti za odabrani filtar.');
        await expect(page.locator('.vijest-kartica')).toHaveCount(0);
        await expect(page).toHaveURL(new RegExp(`trazi=${BEZ_REZULTATA}`));
    });

    test('Otvorena adresa pretrage vijesti javlja da nema rezultata', async ({ page }) => {
        await page.goto(`index.php?stranica=vijesti&trazi=${BEZ_REZULTATA}`);

        await expect(page.locator('.poruka--prazno')).toHaveText('Nema objavljenih vijesti za odabrani filtar.');
        await expect(page.getByLabel('Pretraga')).toHaveValue(BEZ_REZULTATA);
        await expect(page.getByRole('link', { name: 'Poništi filtar' })).toBeVisible();
    });

    test('Pretraga lokacija javlja da nema rezultata', async ({ page }) => {
        await page.goto(`index.php?stranica=lokacije&trazi=${BEZ_REZULTATA}`);

        await expect(page.locator('.poruka--prazno')).toHaveText('Nema lokacija za odabrani filtar.');
    });

    test('API pretraga vraća prazan popis', async ({ request }) => {
        const odgovor = await request.get(`api.php/v1/vijesti?trazi=${BEZ_REZULTATA}`);

        expect(odgovor.status()).toBe(200);
        const tijelo = await odgovor.json();
        expect(tijelo.podaci).toEqual([]);
        expect(tijelo.stranicenje.ukupno).toBe(0);
    });
});

test.describe('Nepostojeći zapis', () => {
    for (const stranica of ['vijest', 'lokacija', 'dogadanje']) {
        test(`Nepostojeća stranica ${stranica} daje 404`, async ({ page }) => {
            await ocekujNijePronadeno(page, `index.php?stranica=${stranica}&id=${NEPOSTOJECI_ID}`);
        });
    }

    test('Nepoznata stranica daje 404', async ({ page }) => {
        await ocekujNijePronadeno(page, 'index.php?stranica=ne-postoji');
    });

    test('Uređivanje nepostojeće vijesti daje 404', async ({ page }) => {
        await prijaviSe(page, UREDNIK);

        await ocekujNijePronadeno(page, `index.php?stranica=admin-vijest&id=${NEPOSTOJECI_ID}`);
    });
});
