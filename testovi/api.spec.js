import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { apiPrijava, ADMINISTRATOR, UREDNIK, KORISNIK } from './pomocno.js';
import { napuniBazu } from './priprema.js';

// Testovi dodaju i brišu vijesti pa kreću od čiste baze
test.beforeAll(napuniBazu);

// Primjeri uz shemu vijest-nova.json (putanja je od korijena projekta, odakle se pokreću testovi)
const primjer = (ime) => JSON.parse(readFileSync(`aplikacija/api/sheme/primjeri/${ime}.json`, 'utf8'));

// Vijest id 4 je napisala Petra Urednica (urednik2), a ne Ivan Urednik (urednik1)
const TUDA_VIJEST = 4;
const NEPOSTOJECI_ID = 99999;

// Odgovor je greška API-ja s očekivanim statusom i porukom. Vraća tijelo za daljnje provjere.
const ocekujGresku = async (odgovor, status, poruka) => {
    expect(odgovor.status()).toBe(status);
    expect(odgovor.headers()['content-type']).toBe('application/json; charset=utf-8');

    const tijelo = await odgovor.json();
    expect(tijelo.greska.status).toBe(status);
    expect(tijelo.greska.poruka).toBe(poruka);

    return tijelo;
};

test.describe('API: nevaljani podaci', () => {
    let urednik;

    test.beforeEach(async ({ request }) => {
        urednik = await apiPrijava(request, UREDNIK);
    });

    test('Vijest koja ne odgovara shemi daje 400 s greškom za svako polje', async ({ request }) => {
        const odgovor = await request.post('api.php/v1/vijesti', { headers: urednik, data: primjer('vijest-nova-nevaljana') });

        const { greska } = await ocekujGresku(odgovor, 400, 'Neispravan unos.');
        expect(Object.keys(greska.polja).sort()).toEqual(
            ['autor_id', 'grad_opcina_id', 'kategorija_id', 'naslov', 'objavljeno_u', 'sadrzaj', 'sazetak', 'status'],
        );
        expect(greska.polja.naslov).toBe('Ne smije biti prazno.');
        expect(greska.polja.sazetak).toBe('Obavezno polje.');
        expect(greska.polja.autor_id).toBe('Polje nije dopušteno.');
    });

    test('Nepostojeća kategorija daje 400 iako tijelo odgovara shemi', async ({ request }) => {
        const vijest = { ...primjer('vijest-nova-valjana'), kategorija_id: NEPOSTOJECI_ID };

        const odgovor = await request.post('api.php/v1/vijesti', { headers: urednik, data: vijest });

        const { greska } = await ocekujGresku(odgovor, 400, 'Neispravan unos.');
        expect(greska.polja).toEqual({ kategorija_id: 'Kategorija ne postoji.' });
    });

    test('Tijelo koje nije ispravan JSON daje 400', async ({ request }) => {
        const odgovor = await request.post('api.php/v1/vijesti', {
            headers: { ...urednik, 'Content-Type': 'application/json' },
            // Buffer da Playwright tekst pošalje kakav jest (običan tekst bi sam pretvorio u JSON string)
            data: Buffer.from('{"naslov": "Bez zatvorene zagrade"'),
        });

        await ocekujGresku(odgovor, 400, 'Tijelo zahtjeva nije ispravan JSON.');
    });

    test('Tijelo koje nije JSON (obrazac) daje 415', async ({ request }) => {
        const odgovor = await request.post('api.php/v1/vijesti', { headers: urednik, form: { naslov: 'Obrazac' } });

        await ocekujGresku(odgovor, 415, 'Tijelo zahtjeva mora biti JSON (Content-Type: application/json).');
    });

    test('Neispravni parametri popisa daju 400', async ({ request }) => {
        const odgovor = await request.get('api.php/v1/vijesti?stranica=prva&po_stranici=500');

        const { greska } = await ocekujGresku(odgovor, 400, 'Neispravni parametri upita.');
        expect(greska.polja).toEqual({ stranica: 'Mora biti pozitivan cijeli broj.', po_stranici: 'Najviše 50.' });
    });

    test('Valjana vijest se sprema (201), a nevaljana izmjena je ne mijenja', async ({ request }) => {
        const dodana = await request.post('api.php/v1/vijesti', { headers: urednik, data: primjer('vijest-nova-valjana') });
        expect(dodana.status()).toBe(201);
        const { podaci } = await dodana.json();
        expect(dodana.headers().location).toContain(`api.php/v1/vijesti/${podaci.id}`);

        const izmjena = await request.patch(`api.php/v1/vijesti/${podaci.id}`, { headers: urednik, data: { naslov: '' } });
        await ocekujGresku(izmjena, 400, 'Neispravan unos.');

        const vijest = await request.get(`api.php/v1/vijesti/${podaci.id}`);
        expect((await vijest.json()).podaci.naslov).toBe(primjer('vijest-nova-valjana').naslov);

        const brisanje = await request.delete(`api.php/v1/vijesti/${podaci.id}`, { headers: urednik });
        expect(brisanje.status()).toBe(204);
        // 204 nema tijelo, pa ni Content-Type
        expect(await brisanje.text()).toBe('');
        expect(brisanje.headers()['content-type']).toBeUndefined();
    });
});

test.describe('API: zahtjev bez potrebnih ovlasti', () => {
    test('Bez tokena dodavanje vijesti daje 401', async ({ request }) => {
        const odgovor = await request.post('api.php/v1/vijesti', { data: primjer('vijest-nova-valjana') });

        await ocekujGresku(odgovor, 401, 'Potrebna je prijava. Pošalji valjani token u zaglavlju Authorization: Bearer <token>.');
        expect(odgovor.headers()['www-authenticate']).toBe('Bearer');
    });

    test('Izmišljeni token daje 401', async ({ request }) => {
        const odgovor = await request.delete(`api.php/v1/vijesti/${TUDA_VIJEST}`, {
            headers: { Authorization: `Bearer ${'0'.repeat(64)}` },
        });

        expect(odgovor.status()).toBe(401);
    });

    test('Prijava s pogrešnom lozinkom ne daje token', async ({ request }) => {
        const odgovor = await request.post('api.php/v1/tokeni', { data: { email: UREDNIK, lozinka: 'PogresnaLozinka1' } });

        await ocekujGresku(odgovor, 401, 'Pogrešan email ili lozinka.');
    });

    test('Registrirani korisnik ne smije dodati vijest ni lokaciju (403)', async ({ request }) => {
        const korisnik = await apiPrijava(request, KORISNIK);

        const vijest = await request.post('api.php/v1/vijesti', { headers: korisnik, data: primjer('vijest-nova-valjana') });
        await ocekujGresku(vijest, 403, 'Nemaš ovlasti za ovu radnju.');

        const lokacija = await request.post('api.php/v1/lokacije', { headers: korisnik, data: {} });
        await ocekujGresku(lokacija, 403, 'Nemaš ovlasti za ovu radnju.');
    });

    test('Urednik ne smije mijenjati ni brisati tuđu vijest (403)', async ({ request }) => {
        const urednik = await apiPrijava(request, UREDNIK);

        const izmjena = await request.patch(`api.php/v1/vijesti/${TUDA_VIJEST}`, { headers: urednik, data: { naslov: 'Tuđa izmjena' } });
        await ocekujGresku(izmjena, 403, 'Možeš mijenjati samo svoje vijesti.');

        const brisanje = await request.delete(`api.php/v1/vijesti/${TUDA_VIJEST}`, { headers: urednik });
        await ocekujGresku(brisanje, 403, 'Možeš mijenjati samo svoje vijesti.');

        // Vijest je ostala ista
        const vijest = await request.get(`api.php/v1/vijesti/${TUDA_VIJEST}`);
        expect((await vijest.json()).podaci.naslov).toBe('Zlatni rat zaštićen od erozije');
    });

    test('Administrator smije mijenjati tuđu vijest', async ({ request }) => {
        const administrator = await apiPrijava(request, ADMINISTRATOR);

        const izmjena = await request.patch(`api.php/v1/vijesti/${TUDA_VIJEST}`, {
            headers: administrator,
            data: { sazetak: 'Postavljene su prirodne prepreke koje čuvaju oblik plaže.' },
        });

        expect(izmjena.status()).toBe(200);
    });

    test('Nakon odjave token više ne vrijedi', async ({ request }) => {
        const urednik = await apiPrijava(request, UREDNIK);

        const odjava = await request.delete('api.php/v1/tokeni', { headers: urednik });
        expect(odjava.status()).toBe(204);

        const odgovor = await request.post('api.php/v1/vijesti', { headers: urednik, data: primjer('vijest-nova-valjana') });
        expect(odgovor.status()).toBe(401);
    });
});

test.describe('API: nepostojeći zapis', () => {
    for (const [resurs, poruka] of [
        ['vijesti', 'Vijest ne postoji.'],
        ['lokacije', 'Lokacija ne postoji.'],
        ['dogadanja', 'Događanje ne postoji.'],
    ]) {
        test(`GET /v1/${resurs}/${NEPOSTOJECI_ID} daje 404`, async ({ request }) => {
            const odgovor = await request.get(`api.php/v1/${resurs}/${NEPOSTOJECI_ID}`);

            await ocekujGresku(odgovor, 404, poruka);
        });
    }

    test('Izmjena i brisanje nepostojeće vijesti daju 404', async ({ request }) => {
        const urednik = await apiPrijava(request, UREDNIK);

        const izmjena = await request.patch(`api.php/v1/vijesti/${NEPOSTOJECI_ID}`, { headers: urednik, data: { naslov: 'Nema je' } });
        await ocekujGresku(izmjena, 404, 'Vijest ne postoji.');

        const brisanje = await request.delete(`api.php/v1/vijesti/${NEPOSTOJECI_ID}`, { headers: urednik });
        await ocekujGresku(brisanje, 404, 'Vijest ne postoji.');
    });

    test('Nepostojeća adresa i verzija daju 404', async ({ request }) => {
        for (const adresa of ['api.php/v1/nepostoji', 'api.php/v2/vijesti', 'api.php/v1/vijesti/abc']) {
            await ocekujGresku(await request.get(adresa), 404, 'Tražena adresa ne postoji.');
        }
    });

    test('Metoda koja nije dopuštena daje 405 s popisom dopuštenih', async ({ request }) => {
        const odgovor = await request.put('api.php/v1/vijesti', { data: {} });

        await ocekujGresku(odgovor, 405, 'Metoda PUT nije dopuštena na ovoj adresi.');
        expect(odgovor.headers().allow).toBe('GET, POST');
    });
});
