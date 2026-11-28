<?php

// Uloge koje uređuju lokacije (sve lokacije, ne samo svoje)
const API_UREDNICI_LOKACIJA = ['administrator', 'urednik'];

// Prosječna ocjena zaokružena na jednu decimalu (null bez recenzija)
function api_prosjek($prosjek)
{
    return $prosjek === null ? null : round((float) $prosjek, 1);
}

// Lokacija iz baze u obliku za API.
// Detalj ima i adresu, koordinate, radno vrijeme, sve fotografije i raspodjelu ocjena,
// a urednički prikaz (i skrivena lokacija) i oznake objavljeno/istaknuto, autora te vrijeme izrade i izmjene.
function api_lokacija($lokacija, $detalj = false, $urednicki = false)
{
    $podaci = [
        'id' => $lokacija['id'],
        'naziv' => $lokacija['naziv'],
        'opis' => $lokacija['opis'],
        'vrsta' => ['id' => $lokacija['vrsta_id'], 'naziv' => $lokacija['vrsta']],
        'grad_opcina' => ['id' => $lokacija['grad_opcina_id'], 'naziv' => $lokacija['grad_opcina']],
        'zupanija' => ['id' => $lokacija['zupanija_id'], 'naziv' => $lokacija['zupanija']],
    ];

    if (!$detalj) {
        $podaci['slika'] = api_adresa(adresa_slike_lokacije($lokacija['slika_id']));
        $podaci['ocjena'] = ['prosjek' => api_prosjek($lokacija['prosjek']), 'broj' => (int) $lokacija['broj_recenzija']];
        return $podaci;
    }

    $sazetak = recenzije_sazetak($lokacija['id']);

    $podaci += [
        'adresa' => $lokacija['adresa'],
        'lat' => (float) $lokacija['lat'],
        'lng' => (float) $lokacija['lng'],
        // Isti oblik kao u bazi: {"pon": ["09:00", "17:00"], …, "ned": null, "napomena": "…"}; null = uvijek otvoreno
        'radno_vrijeme' => $lokacija['radno_vrijeme'] === null ? null : json_decode($lokacija['radno_vrijeme'], true),
        'fotografije' => array_map(fn ($fotografija) => [
            'adresa' => api_adresa(adresa_slike_lokacije($fotografija['id'])),
            'sirina' => $fotografija['sirina'],
            'visina' => $fotografija['visina'],
        ], fotografije_lokacije($lokacija['id'])),
        'ocjena' => [
            'prosjek' => api_prosjek($sazetak['prosjek']),
            'broj' => $sazetak['broj'],
            // Broj recenzija po ocjeni, od 5 do 1
            'raspodjela' => $sazetak['raspodjela'],
        ],
    ];

    if ($urednicki) {
        $podaci['objavljeno'] = (bool) $lokacija['objavljeno'];
        $podaci['istaknuto'] = (bool) $lokacija['istaknuto'];
        $podaci['autor'] = $lokacija['autor'];
        $podaci['kreirano'] = api_datum($lokacija['kreirano']);
        $podaci['azurirano'] = api_datum($lokacija['azurirano']);
    }

    return $podaci;
}

// GET /v1/vrste-lokacija
function api_vrste_lokacija_popis()
{
    api_odgovor(vrste_lokacija_sve());
}

// GET /v1/lokacije — objavljene lokacije po nazivu.
// Filtri: zupanija, grad_opcina, vrsta (id-ovi; grad/općina ima prednost pred županijom), trazi (naziv ili opis) i istaknuto=1.
function api_lokacije_popis()
{
    $greske = [];
    [$stranica, $po_stranici] = api_stranicenje($greske);
    $filtar = [
        'zupanija' => api_get_broj('zupanija', $greske),
        'grad_opcina' => api_get_broj('grad_opcina', $greske),
        'vrsta' => api_get_broj('vrsta', $greske),
        'trazi' => api_get_tekst('trazi', $greske),
        'istaknuto' => api_get_broj('istaknuto', $greske, 0, 1) === 1,
    ];

    if (count($greske) > 0) {
        api_greska(400, 'Neispravni parametri upita.', $greske);
    }

    $ukupno = lokacije_javne_broj($filtar);
    $lokacije = lokacije_javne($filtar, $po_stranici, ($stranica - 1) * $po_stranici);

    api_odgovor(
        array_map('api_lokacija', $lokacije),
        200,
        ['stranicenje' => api_podaci_stranicenja($stranica, $po_stranici, $ukupno)]
    );
}

// GET /v1/lokacije/{id}/recenzije — recenzije objavljene lokacije koje nisu skrivene, najnovije prve.
// Skrivena ili nepostojeća lokacija daje 404.
function api_recenzije_lokacije($id)
{
    if (lokacija_javna_po_id($id) === null) {
        api_greska(404, 'Lokacija ne postoji.');
    }

    $greske = [];
    [$stranica, $po_stranici] = api_stranicenje($greske);

    if (count($greske) > 0) {
        api_greska(400, 'Neispravni parametri upita.', $greske);
    }

    $recenzije = array_map(fn ($recenzija) => [
        'id' => $recenzija['id'],
        'ocjena' => $recenzija['ocjena'],
        // Tekst nije obavezan (null ako ga nema)
        'tekst' => $recenzija['tekst'],
        'autor' => $recenzija['autor'],
        'kreirano' => api_datum($recenzija['kreirano']),
    ], recenzije_javne($id, $po_stranici, ($stranica - 1) * $po_stranici));

    api_odgovor(
        $recenzije,
        200,
        ['stranicenje' => api_podaci_stranicenja($stranica, $po_stranici, recenzije_sazetak($id)['broj'])]
    );
}

// GET /v1/lokacije/{id} — objavljena lokacija. Skrivenu vide samo urednik i administrator (s tokenom),
// a svi ostali dobivaju 404, kao da ne postoji.
function api_lokacija_detalj($id)
{
    $lokacija = lokacija_javna_po_id($id);
    if ($lokacija !== null) {
        api_odgovor(api_lokacija($lokacija, true));
    }

    $korisnik = api_korisnik();
    $lokacija = lokacija_po_id($id);
    if ($lokacija === null || $korisnik === null || !in_array($korisnik['uloga'], API_UREDNICI_LOKACIJA, true)) {
        api_greska(404, 'Lokacija ne postoji.');
    }

    api_odgovor(api_lokacija($lokacija, true, true));
}

// Radno vrijeme iz API-ja (već provjereno shemom) u obliku polja obrasca,
// da ga provjeri i pretvori u JSON za bazu isti radno_vrijeme_u_json() kao u administraciji
function api_radno_vrijeme_za_provjeru($radno_vrijeme)
{
    $obrazac = ['ima' => $radno_vrijeme !== null, 'dani' => [], 'napomena' => trim($radno_vrijeme['napomena'] ?? '')];

    foreach (array_keys(DANI_U_TJEDNU) as $dan) {
        $vrijeme = $radno_vrijeme[$dan] ?? null;
        $obrazac['dani'][$dan] = $vrijeme === null ? ['', '', true] : [$vrijeme[0], $vrijeme[1], false];
    }

    return $obrazac;
}

// Radno vrijeme za bazu (JSON ili null). Greške se dodaju u $greske pod radno_vrijeme.<dan>.
function api_radno_vrijeme_u_json($radno_vrijeme, &$greske)
{
    [$json, $greske_dana] = radno_vrijeme_u_json(api_radno_vrijeme_za_provjeru($radno_vrijeme));

    foreach ($greske_dana as $dan => $poruka) {
        $greske['radno_vrijeme.' . $dan] = $poruka;
    }

    return $json;
}

// Provjera koju shema ne može napraviti (postoje li vrsta i grad, je li naziv zauzet u gradu).
// $greske već mogu imati greške radnog vremena. Ključevi grešaka su nazivi polja API-ja.
function api_provjeri_lokaciju($lokacija, $osim_id, $greske)
{
    $greske += provjeri_lokaciju($lokacija, 0, $osim_id);

    $nazivi = [
        'vrsta' => ['vrsta_id', 'Vrsta lokacije ne postoji.'],
        'grad_opcina' => ['grad_opcina_id', 'Grad ili općina ne postoji.'],
        'koordinate' => ['lat', null],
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

// Adresa iz tijela: prazna ili null znači bez adrese
function api_adresa_lokacije($adresa)
{
    $adresa = trim($adresa ?? '');

    return $adresa === '' ? null : $adresa;
}

// Koordinate iz tijela. Bez njih (null) lokacija dobiva koordinate sjedišta grada/općine, kao u obrascu.
function api_koordinate_lokacije($lat, $lng, $grad_opcina_id)
{
    if ($lat === null) {
        $grad_opcina = grad_opcina_po_id($grad_opcina_id);
        return [(float) $grad_opcina['lat'], (float) $grad_opcina['lng']];
    }

    return [round((float) $lat, 6), round((float) $lng, 6)];
}

// Lokacija za izmjenu. Pravo imaju administrator i urednik (sve lokacije), a nepostojeća daje 404.
function api_lokacija_za_izmjenu($id)
{
    api_zahtijevaj_ulogu(API_UREDNICI_LOKACIJA);
    $lokacija = lokacija_po_id($id);

    if ($lokacija === null) {
        api_greska(404, 'Lokacija ne postoji.');
    }

    return $lokacija;
}

// POST /v1/lokacije — nova lokacija (bez fotografija). Autor je prijavljeni korisnik.
function api_lokacija_dodaj()
{
    $korisnik = api_zahtijevaj_ulogu(API_UREDNICI_LOKACIJA);
    $tijelo = api_tijelo('lokacija-nova');

    $greske = [];
    $lokacija = [
        'vrsta_id' => $tijelo['vrsta_id'],
        'grad_opcina_id' => $tijelo['grad_opcina_id'],
        'naziv' => trim($tijelo['naziv']),
        'opis' => trim($tijelo['opis']),
        'adresa' => api_adresa_lokacije($tijelo['adresa'] ?? null),
        'lat' => null,
        'lng' => null,
        'radno_vrijeme' => api_radno_vrijeme_u_json($tijelo['radno_vrijeme'] ?? null, $greske),
        'objavljeno' => !empty($tijelo['objavljeno']) ? 1 : 0,
        'istaknuto' => !empty($tijelo['istaknuto']) ? 1 : 0,
    ];
    api_provjeri_lokaciju($lokacija, 0, $greske);

    [$lokacija['lat'], $lokacija['lng']] = api_koordinate_lokacije($tijelo['lat'] ?? null, $tijelo['lng'] ?? null, $lokacija['grad_opcina_id']);
    $id = lokacija_dodaj($lokacija, $korisnik['id']);

    header('Location: ' . api_adresa('api.php/v1/lokacije/' . $id));
    api_odgovor(api_lokacija(lokacija_po_id($id), true, true), 201);
}

// PATCH /v1/lokacije/{id} — mijenjaju se samo poslana polja. Fotografije ostaju kakve jesu.
function api_lokacija_izmijeni($id)
{
    $postojeca = api_lokacija_za_izmjenu($id);
    $tijelo = api_tijelo('lokacija-izmjena');

    $greske = [];
    $lokacija = [
        'vrsta_id' => $tijelo['vrsta_id'] ?? $postojeca['vrsta_id'],
        'grad_opcina_id' => $tijelo['grad_opcina_id'] ?? $postojeca['grad_opcina_id'],
        'naziv' => isset($tijelo['naziv']) ? trim($tijelo['naziv']) : $postojeca['naziv'],
        'opis' => isset($tijelo['opis']) ? trim($tijelo['opis']) : $postojeca['opis'],
        'adresa' => array_key_exists('adresa', $tijelo) ? api_adresa_lokacije($tijelo['adresa']) : $postojeca['adresa'],
        'lat' => (float) $postojeca['lat'],
        'lng' => (float) $postojeca['lng'],
        'radno_vrijeme' => array_key_exists('radno_vrijeme', $tijelo)
            ? api_radno_vrijeme_u_json($tijelo['radno_vrijeme'], $greske) : $postojeca['radno_vrijeme'],
        'objavljeno' => isset($tijelo['objavljeno']) ? (int) $tijelo['objavljeno'] : (int) $postojeca['objavljeno'],
        'istaknuto' => isset($tijelo['istaknuto']) ? (int) $tijelo['istaknuto'] : (int) $postojeca['istaknuto'],
    ];
    api_provjeri_lokaciju($lokacija, $id, $greske);

    // Koordinate se šalju zajedno (shema). Bez njih ostaju postojeće, a null znači sjedište grada/općine.
    if (array_key_exists('lat', $tijelo)) {
        [$lokacija['lat'], $lokacija['lng']] = api_koordinate_lokacije($tijelo['lat'], $tijelo['lng'], $lokacija['grad_opcina_id']);
    }

    lokacija_uredi($id, $lokacija);

    api_odgovor(api_lokacija(lokacija_po_id($id), true, true));
}

// DELETE /v1/lokacije/{id} — briše lokaciju s fotografijama i recenzijama.
// Događanjima na toj lokaciji lokacija se samo uklanja (ostaju grad i adresa).
function api_lokacija_obrisi($id)
{
    $lokacija = api_lokacija_za_izmjenu($id);

    obrisi_lokaciju_s_fotografijama($lokacija);

    api_bez_sadrzaja();
}
