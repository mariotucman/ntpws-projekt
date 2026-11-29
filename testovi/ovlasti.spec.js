import { test, expect } from '@playwright/test';
import { prijaviSe, ADMINISTRATOR, UREDNIK, KORISNIK } from './pomocno.js';
import { napuniBazu } from './priprema.js';

// Testovi ovise o točno određenim zapisima iz testnih podataka (vijest id 4 i njezin autor) pa kreću od čiste baze
test.beforeAll(napuniBazu);

// Vijest id 4 je napisala Petra Urednica (urednik2), a ne Ivan Urednik (urednik1)
const TUDA_VIJEST = 4;
const NASLOV_TUDE_VIJESTI = 'Zlatni rat zaštićen od erozije';

// CSRF token iz obrasca na stranici, da se zahtjev može poslati i mimo obrasca (kao da ga je netko krivotvorio)
const csrfToken = (page) => page.locator('input[name="csrf_token"]').first().inputValue();

// Šalje POST na stranicu aplikacije kolačićima prijavljenog korisnika, bez praćenja preusmjerenja
const posalji = async (page, adresa, polja) => page.request.post(adresa, {
    form: { csrf_token: await csrfToken(page), ...polja },
    maxRedirects: 0,
});

test.describe('Administracija bez prijave', () => {
    for (const stranica of ['admin-vijesti', 'admin-vijest', 'admin-lokacije', 'admin-korisnici']) {
        test(`Stranica ${stranica} šalje posjetitelja na prijavu`, async ({ page }) => {
            await page.goto(`index.php?stranica=${stranica}`);

            await expect(page).toHaveURL(/stranica=prijava/);
            await expect(page.locator('.poruka--greska')).toHaveText('Za ovu stranicu se prvo prijavi.');
        });
    }

    test('Registrirani korisnik ne može otvoriti administraciju', async ({ page }) => {
        await prijaviSe(page, KORISNIK);
        await expect(page.locator('.izbornik')).not.toContainText('Administracija');

        const odgovor = await page.goto('index.php?stranica=admin-vijesti');

        expect(odgovor.status()).toBe(403);
        await expect(page.locator('.vrh__opis')).toHaveText('Nemaš ovlasti za ovu stranicu.');
    });

    test('Urednik ne može otvoriti upravljanje korisnicima', async ({ page }) => {
        await prijaviSe(page, UREDNIK);

        const odgovor = await page.goto('index.php?stranica=admin-korisnici');

        expect(odgovor.status()).toBe(403);
        await expect(page.locator('.vrh__opis')).toHaveText('Nemaš ovlasti za ovu stranicu.');
    });
});

test.describe('Urednik i tuđa vijest', () => {
    test.beforeEach(async ({ page }) => {
        await prijaviSe(page, UREDNIK);
    });

    test('Ne može otvoriti obrazac za uređivanje tuđe vijesti', async ({ page }) => {
        const odgovor = await page.goto(`index.php?stranica=admin-vijest&id=${TUDA_VIJEST}`);

        expect(odgovor.status()).toBe(403);
        await expect(page.locator('.vrh__opis')).toHaveText('Možeš uređivati samo svoje vijesti.');
    });

    test('Ne može spremiti izmjenu tuđe vijesti poslanu mimo obrasca', async ({ page }) => {
        const odgovor = await posalji(page, `index.php?stranica=admin-vijest&id=${TUDA_VIJEST}`, {
            naslov: 'Promijenio urednik koji nije autor',
            sazetak: 'Ovo se ne smije spremiti.',
            sadrzaj: 'Ovo se ne smije spremiti.',
            kategorija: '5',
            status: 'objavljeno',
        });

        // Razlog odbijanja je autor, a ne neispravan CSRF token
        expect(odgovor.status()).toBe(403);
        expect(await odgovor.text()).toContain('Možeš uređivati samo svoje vijesti.');

        // Vijest je ostala ista
        await page.goto(`index.php?stranica=vijest&id=${TUDA_VIJEST}`);
        await expect(page.locator('.vrh__naslov')).toHaveText(NASLOV_TUDE_VIJESTI);
    });

    test('Ne može obrisati tuđu vijest', async ({ page }) => {
        const odgovor = await posalji(page, `index.php?stranica=admin-vijest-obrisi&id=${TUDA_VIJEST}`, {});

        expect(odgovor.status()).toBe(403);
        expect(await odgovor.text()).toContain('Možeš brisati samo svoje vijesti.');

        const vijest = await page.goto(`index.php?stranica=vijest&id=${TUDA_VIJEST}`);
        expect(vijest.status()).toBe(200);
    });
});

test.describe('Promjena vlastite uloge', () => {
    test('Korisnik ne može sebi dodijeliti ulogu kroz profil', async ({ page }) => {
        await prijaviSe(page, KORISNIK);
        await page.goto('index.php?stranica=profil');

        // Obrazac profila nema polje za ulogu pa se uloga šalje ručno uz ime i email
        const odgovor = await posalji(page, 'index.php?stranica=profil', {
            ime: 'Marko Turist',
            email: KORISNIK,
            uloga: 'administrator',
            uloga_id: '3',
        });
        expect(odgovor.status()).toBe(302);

        await page.goto('index.php?stranica=profil');
        await expect(page.locator('.vrh__opis')).toContainText('Registrirani korisnik');
        await expect(page.locator('.izbornik')).not.toContainText('Administracija');
    });

    test('Korisnik ne može otvoriti obrazac za promjenu uloge', async ({ page }) => {
        await prijaviSe(page, KORISNIK);

        const odgovor = await posalji(page, 'index.php?stranica=admin-korisnik&id=4', { uloga: 'administrator', aktivan: '1' });

        expect(odgovor.status()).toBe(403);
        expect(await odgovor.text()).toContain('Nemaš ovlasti za ovu stranicu.');
        await page.goto('index.php?stranica=profil');
        await expect(page.locator('.vrh__opis')).toContainText('Registrirani korisnik');
    });

    test('Administrator ne može promijeniti vlastitu ulogu', async ({ page }) => {
        await prijaviSe(page, ADMINISTRATOR);

        const stranica = await page.goto('index.php?stranica=admin-korisnik&id=1');
        expect(stranica.status()).toBe(403);
        await expect(page.locator('.vrh__opis')).toHaveText('Ne možeš mijenjati vlastitu ulogu ni deaktivirati vlastiti račun.');

        const odgovor = await posalji(page, 'index.php?stranica=admin-korisnik&id=1', { uloga: 'korisnik' });
        expect(odgovor.status()).toBe(403);
        expect(await odgovor.text()).toContain('Ne možeš mijenjati vlastitu ulogu');

        await page.goto('index.php?stranica=profil');
        await expect(page.locator('.vrh__opis')).toContainText('Administrator');
    });
});
