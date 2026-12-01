<?php
// Sprema izmišljenu prognozu za grad/općinu u predmemoriju testne baze, kao da je zadnje uspješno dohvaćanje bilo prije dva sata.
// Pokreće je testovi/prognoza.spec.js: php testovi/prognoza-predmemorija.php <grad_opcina_id>

require __DIR__ . '/../aplikacija/konfiguracija.php';
require __DIR__ . '/../aplikacija/baza.php';

if (!preg_match('/^[a-z_]+_test$/', BAZA_NAZIV)) {
    fwrite(STDERR, 'Baza „' . BAZA_NAZIV . '” nije testna (naziv mora završavati na _test). Ništa nije promijenjeno.' . PHP_EOL);
    exit(1);
}

// Sedam dana od danas, svaki dan vedro i 20 °C
$dani = [];
for ($i = 0; $i < 7; $i++) {
    $dani[] = [
        'datum' => date('Y-m-d', strtotime("+$i days")),
        'kod' => 0,
        'najvisa' => 20.0,
        'najniza' => 10.0,
        'oborine' => 0,
        'vjetar' => 5.0,
    ];
}

db_izvrsi(
    'INSERT INTO predmemorija_prognoze (grad_opcina_id, podaci, dohvaceno, istjece) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE podaci = VALUES(podaci), dohvaceno = VALUES(dohvaceno), istjece = VALUES(istjece)',
    [(int) $argv[1], json_encode($dani, JSON_PRESERVE_ZERO_FRACTION), date('Y-m-d H:i:s', time() - 7200), date('Y-m-d H:i:s', time() - 3600)]
);
