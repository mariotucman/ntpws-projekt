<?php

// GET /v1/zupanije
function api_zupanije_popis()
{
    api_odgovor(zupanije_sve());
}

// GET /v1/gradovi-opcine — svih 556 gradova i općina ili, uz ?zupanija=, samo iz jedne županije
function api_gradovi_opcine_popis()
{
    $greske = [];
    $zupanija_id = api_get_broj('zupanija', $greske);

    if (count($greske) > 0) {
        api_greska(400, 'Neispravni parametri upita.', $greske);
    }

    $gradovi = array_map(fn ($grad) => [
        'id' => $grad['id'],
        'naziv' => $grad['naziv'],
        'vrsta' => $grad['vrsta'],
        'zupanija_id' => $grad['zupanija_id'],
        // DECIMAL iz baze dolazi kao tekst
        'lat' => (float) $grad['lat'],
        'lng' => (float) $grad['lng'],
    ], gradovi_opcine_detaljno($zupanija_id));

    api_odgovor($gradovi);
}
