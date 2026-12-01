<?php
// Kopira fotografije lokacija, vijesti i događanja iz testni-podaci/fotografije/ u mapu prijenosi/, gdje ih traže zapisi iz baza/testni_podaci.sql.
// Pokreće se nakon uvoza testnih podataka: php baza/fotografije.php

require __DIR__ . '/../aplikacija/sigurnost.php';

$izvor = __DIR__ . '/../testni-podaci/fotografije';

if (!is_dir(MAPA_PRIJENOSA)) {
    mkdir(MAPA_PRIJENOSA);
}

$broj = 0;
foreach (glob($izvor . '/*.jpg') as $datoteka) {
    if (!copy($datoteka, MAPA_PRIJENOSA . '/' . basename($datoteka))) {
        fwrite(STDERR, 'Fotografija ' . basename($datoteka) . ' nije kopirana.' . PHP_EOL);
        exit(1);
    }
    $broj++;
}

echo 'Kopirano fotografija: ' . $broj . PHP_EOL;
