<?php
// Stvara testnu bazu ispočetka iz baza/*.sql. Pokreće ju testovi/priprema.js prije testova.
// Naziv baze dolazi iz varijable okruženja BAZA_NAZIV (playwright.config.js).

require __DIR__ . '/../aplikacija/konfiguracija.php';

// SQL skripte brišu sve tablice pa se smiju izvršiti samo nad testnom bazom
if (!preg_match('/^[a-z_]+_test$/', BAZA_NAZIV)) {
    fwrite(STDERR, 'Baza „' . BAZA_NAZIV . '” nije testna (naziv mora završavati na _test). Ništa nije promijenjeno.' . PHP_EOL);
    exit(1);
}

// Prvo se pripremi sav SQL, a izvršava se tek kad je sigurno da nigdje ne ostaje prava baza
$sql = '';
foreach (['shema', 'teritorij', 'testni_podaci'] as $datoteka) {
    $sadrzaj = file_get_contents(__DIR__ . '/../baza/' . $datoteka . '.sql');
    $sadrzaj = str_replace(
        ['CREATE DATABASE IF NOT EXISTS mjestopis ', 'USE mjestopis;'],
        ['CREATE DATABASE IF NOT EXISTS ' . BAZA_NAZIV . ' ', 'USE ' . BAZA_NAZIV . ';'],
        $sadrzaj
    );

    preg_match_all('/^\s*(?:USE|CREATE DATABASE(?: IF NOT EXISTS)?)\s+`?(\w+)/mi', $sadrzaj, $nazivi);
    if (!str_contains($sadrzaj, 'USE ' . BAZA_NAZIV . ';') || array_unique($nazivi[1]) !== [BAZA_NAZIV]) {
        fwrite(STDERR, 'baza/' . $datoteka . '.sql ne koristi samo testnu bazu. Ništa nije promijenjeno.' . PHP_EOL);
        exit(1);
    }

    $sql .= $sadrzaj . "\n";
}

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
$veza = mysqli_connect(BAZA_POSLUZITELJ, BAZA_KORISNIK, BAZA_LOZINKA, '', BAZA_PORT);
mysqli_set_charset($veza, 'utf8mb4');

// Greška u bilo kojoj naredbi prekida skriptu
mysqli_multi_query($veza, $sql);
while (mysqli_more_results($veza)) {
    mysqli_next_result($veza);
}

// Fotografije lokacija iz testnih podataka
require __DIR__ . '/../baza/fotografije.php';
