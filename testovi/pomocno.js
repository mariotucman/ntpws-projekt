import { expect } from '@playwright/test';

// Korisnici iz baza/testni_podaci.sql. Svi imaju istu lozinku, a ona je u datoteci .env (playwright.config.js).
export const LOZINKA = process.env.TEST_LOZINKA;
export const ADMINISTRATOR = 'admin@mjestopis.test';
export const UREDNIK = 'urednik1@mjestopis.test';
export const DRUGI_UREDNIK = 'urednik2@mjestopis.test';
export const KORISNIK = 'korisnik@mjestopis.test';

// Prijava kroz obrazac
export const prijaviSe = async (page, email, lozinka = LOZINKA) => {
    await page.goto('index.php?stranica=prijava');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Lozinka').fill(lozinka);
    await page.locator('.obrazac-kartica__gumb').click();
    // Ime prijavljenog korisnika je u zaglavlju (na mobitelu skriveno iza gumba izbornika pa se ne traži da bude vidljivo)
    await expect(page.locator('.racun__korisnik')).toBeAttached();
};

// Prijava na API. Vraća zaglavlje koje se šalje uz zahtjeve.
export const apiPrijava = async (request, email, lozinka = LOZINKA) => {
    const odgovor = await request.post('api.php/v1/tokeni', { data: { email, lozinka } });
    expect(odgovor.status()).toBe(201);
    const { podaci } = await odgovor.json();

    return { Authorization: `Bearer ${podaci.token}` };
};
