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
