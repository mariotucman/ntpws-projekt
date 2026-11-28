<?php

// Uloge koje uređuju događanja (sva događanja, ne samo svoja)
const API_UREDNICI_DOGADANJA = ['administrator', 'urednik'];

// Završilo je kad je prošao završetak, a događanje bez završetka kad je prošao dan početka
function api_dogadanje_zavrsilo($dogadanje)
{
    $kraj = $dogadanje['zavrsetak'] ?? date('Y-m-d 23:59:59', strtotime($dogadanje['pocetak']));

    return strtotime($kraj) < time();
}

// Događanje iz baze u obliku za API. Detalj ima i opis i oznaku završilo,
// a urednički prikaz (i skriveno događanje) oznake objavljeno/istaknuto, autora te vrijeme izrade i izmjene.
function api_dogadanje($dogadanje, $detalj = false, $urednicki = false)
{
    $podaci = [
        'id' => $dogadanje['id'],
        'naziv' => $dogadanje['naziv'],
        'vrsta' => ['id' => $dogadanje['vrsta_id'], 'naziv' => $dogadanje['vrsta']],
        'pocetak' => api_datum($dogadanje['pocetak']),
        // null: nema završetka (jednodnevno)
        'zavrsetak' => api_datum($dogadanje['zavrsetak']),
        // Cijena u eurima; null znači besplatno
        'cijena' => $dogadanje['cijena'] === null ? null : (float) $dogadanje['cijena'],
        'na_otvorenom' => (bool) $dogadanje['na_otvorenom'],
        'grad_opcina' => ['id' => $dogadanje['grad_opcina_id'], 'naziv' => $dogadanje['grad_opcina']],
        'zupanija' => ['id' => $dogadanje['zupanija_id'], 'naziv' => $dogadanje['zupanija']],
        // Lokacija iz baze samo ako je objavljena (inače bi otkrila skrivenu lokaciju)
        'lokacija' => $dogadanje['lokacija_id'] !== null && (int) $dogadanje['lokacija_objavljena'] === 1
            ? ['id' => $dogadanje['lokacija_id'], 'naziv' => $dogadanje['lokacija']] : null,
        'adresa' => $dogadanje['adresa'],
        // Događanje nema zadanu sliku: bez slike je null
        'slika' => $dogadanje['slika_id'] === null ? null : api_adresa('index.php?stranica=slika&id=' . $dogadanje['slika_id']),
    ];

    if ($detalj) {
        $podaci['opis'] = $dogadanje['opis'];
        $podaci['zavrsilo'] = api_dogadanje_zavrsilo($dogadanje);
    }

    if ($urednicki) {
        $podaci['objavljeno'] = (bool) $dogadanje['objavljeno'];
        $podaci['istaknuto'] = (bool) $dogadanje['istaknuto'];
        $podaci['autor'] = $dogadanje['autor'];
        $podaci['kreirano'] = api_datum($dogadanje['kreirano']);
        $podaci['azurirano'] = api_datum($dogadanje['azurirano']);
    }

    return $podaci;
}

// GET /v1/vrste-dogadanja
function api_vrste_dogadanja_popis()
{
    api_odgovor(vrste_dogadanja_sve());
}

// GET /v1/dogadanja — objavljena događanja koja nisu završila, po danu i vremenu početka.
// Filtri: zupanija, grad_opcina, vrsta (id-ovi; grad/općina ima prednost pred županijom), od i do (GGGG-MM-DD;
// događanje je u razdoblju ako se s njim preklapa), trazi (naziv) i istaknuto=1.
function api_dogadanja_popis()
{
    $greske = [];
    [$stranica, $po_stranici] = api_stranicenje($greske);
    $od = api_get_datum('od', $greske);
    $do = api_get_datum('do', $greske);
    $filtar = [
        'zupanija' => api_get_broj('zupanija', $greske),
        'grad_opcina' => api_get_broj('grad_opcina', $greske),
        'vrsta' => api_get_broj('vrsta', $greske),
        'trazi' => api_get_tekst('trazi', $greske),
        'istaknuto' => api_get_broj('istaknuto', $greske, 0, 1) === 1,
        // Prošla događanja se ne vide, pa razdoblje ne počinje prije danas
        'od' => $od !== null && $od > date('Y-m-d') ? $od : date('Y-m-d'),
        'do' => $do,
    ];

    if ($od !== null && $do !== null && $do < $od) {
        $greske['do'] = 'Ne smije biti prije datuma od.';
    }
    if (count($greske) > 0) {
        api_greska(400, 'Neispravni parametri upita.', $greske);
    }

    $ukupno = dogadanja_javna_broj($filtar);
    $dogadanja = dogadanja_javna($filtar, $po_stranici, ($stranica - 1) * $po_stranici);

    api_odgovor(
        array_map('api_dogadanje', $dogadanja),
        200,
        ['stranicenje' => api_podaci_stranicenja($stranica, $po_stranici, $ukupno)]
    );
}

// GET /v1/dogadanja/{id} — objavljeno događanje, i kad je završilo (zavrsilo: true).
// Skriveno vide samo urednik i administrator (s tokenom), a svi ostali dobivaju 404.
function api_dogadanje_detalj($id)
{
    $dogadanje = dogadanje_javno_po_id($id);
    if ($dogadanje !== null) {
        api_odgovor(api_dogadanje($dogadanje, true));
    }

    $korisnik = api_korisnik();
    $dogadanje = dogadanje_po_id($id);
    if ($dogadanje === null || $korisnik === null || !in_array($korisnik['uloga'], API_UREDNICI_DOGADANJA, true)) {
        api_greska(404, 'Događanje ne postoji.');
    }

    api_odgovor(api_dogadanje($dogadanje, true, true));
}

// Datum i vrijeme iz tijela (RFC 3339, već provjereno shemom) u lokalnom vremenu za bazu, ili null
function api_datum_vrijeme_u_bazu($vrijednost)
{
    return $vrijednost === null ? null : date('Y-m-d H:i:s', strtotime($vrijednost));
}

// Adresa iz tijela: prazna ili null znači bez adrese
function api_adresa_dogadanja($adresa)
{
    $adresa = trim($adresa ?? '');

    return $adresa === '' ? null : $adresa;
}

// Provjera koju shema ne može napraviti (postoje li vrsta i grad, je li lokacija u tom gradu,
// završetak nakon početka). Ključevi grešaka su nazivi polja API-ja.
function api_provjeri_dogadanje($dogadanje)
{
    $greske = provjeri_dogadanje($dogadanje, 0);

    $nazivi = [
        'vrsta' => ['vrsta_id', 'Vrsta događanja ne postoji.'],
        'grad_opcina' => ['grad_opcina_id', 'Grad ili općina ne postoji.'],
        'lokacija' => ['lokacija_id', null],
    ];
    foreach ($nazivi as $obrazac => [$polje, $poruka]) {
        if (isset($greske[$obrazac])) {
            $greske[$polje] = $poruka ?? $greske[$obrazac];
            unset($greske[$obrazac]);
        }
    }

    if (count($greske) > 0) {
        api_greska(400, 'Neispravan unos.', $greske);
    }
}

// Događanje za izmjenu. Pravo imaju administrator i urednik (sva događanja), a nepostojeće daje 404.
function api_dogadanje_za_izmjenu($id)
{
    api_zahtijevaj_ulogu(API_UREDNICI_DOGADANJA);
    $dogadanje = dogadanje_po_id($id);

    if ($dogadanje === null) {
        api_greska(404, 'Događanje ne postoji.');
    }

    return $dogadanje;
}

// POST /v1/dogadanja — novo događanje (bez slike). Autor je prijavljeni korisnik.
function api_dogadanje_dodaj()
{
    $korisnik = api_zahtijevaj_ulogu(API_UREDNICI_DOGADANJA);
    $tijelo = api_tijelo('dogadanje-novo');

    $dogadanje = [
        'vrsta_id' => $tijelo['vrsta_id'],
        'grad_opcina_id' => $tijelo['grad_opcina_id'],
        'lokacija_id' => $tijelo['lokacija_id'] ?? null,
        'slika_id' => null,
        'naziv' => trim($tijelo['naziv']),
        'opis' => trim($tijelo['opis']),
        'adresa' => api_adresa_dogadanja($tijelo['adresa'] ?? null),
        'pocetak' => api_datum_vrijeme_u_bazu($tijelo['pocetak']),
        'zavrsetak' => api_datum_vrijeme_u_bazu($tijelo['zavrsetak'] ?? null),
        'cijena' => isset($tijelo['cijena']) ? round((float) $tijelo['cijena'], 2) : null,
        'na_otvorenom' => !empty($tijelo['na_otvorenom']) ? 1 : 0,
        'objavljeno' => !empty($tijelo['objavljeno']) ? 1 : 0,
        'istaknuto' => !empty($tijelo['istaknuto']) ? 1 : 0,
    ];
    api_provjeri_dogadanje($dogadanje);

    $id = dogadanje_dodaj($dogadanje, $korisnik['id']);

    header('Location: ' . api_adresa('api.php/v1/dogadanja/' . $id));
    api_odgovor(api_dogadanje(dogadanje_po_id($id), true, true), 201);
}

// PATCH /v1/dogadanja/{id} — mijenjaju se samo poslana polja. Slika ostaje kakva jest.
// Uz promjenu grada/općine treba promijeniti i lokaciju (ili je ukloniti s null), jer lokacija mora biti u tom gradu.
function api_dogadanje_izmijeni($id)
{
    $postojece = api_dogadanje_za_izmjenu($id);
    $tijelo = api_tijelo('dogadanje-izmjena');

    // Polje iz tijela ako je poslano (i kad je null), inače postojeća vrijednost
    $polje = fn ($kljuc, $pretvori = null) => array_key_exists($kljuc, $tijelo)
        ? ($pretvori === null ? $tijelo[$kljuc] : $pretvori($tijelo[$kljuc]))
        : $postojece[$kljuc];

    $dogadanje = [
        'vrsta_id' => $polje('vrsta_id'),
        'grad_opcina_id' => $polje('grad_opcina_id'),
        'lokacija_id' => $polje('lokacija_id'),
        'slika_id' => $postojece['slika_id'],
        'naziv' => $polje('naziv', 'trim'),
        'opis' => $polje('opis', 'trim'),
        'adresa' => $polje('adresa', 'api_adresa_dogadanja'),
        'pocetak' => $polje('pocetak', 'api_datum_vrijeme_u_bazu'),
        'zavrsetak' => $polje('zavrsetak', 'api_datum_vrijeme_u_bazu'),
        'cijena' => $polje('cijena', fn ($cijena) => $cijena === null ? null : round((float) $cijena, 2)),
        'na_otvorenom' => (int) $polje('na_otvorenom'),
        'objavljeno' => (int) $polje('objavljeno'),
        'istaknuto' => (int) $polje('istaknuto'),
    ];
    api_provjeri_dogadanje($dogadanje);

    dogadanje_uredi($id, $dogadanje);

    api_odgovor(api_dogadanje(dogadanje_po_id($id), true, true));
}

// DELETE /v1/dogadanja/{id} — briše događanje i njegovu sliku (i stavke planova s tim događanjem)
function api_dogadanje_obrisi($id)
{
    $dogadanje = api_dogadanje_za_izmjenu($id);

    obrisi_dogadanje_sa_slikom($dogadanje);

    api_bez_sadrzaja();
}
