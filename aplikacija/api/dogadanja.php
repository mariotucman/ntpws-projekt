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
