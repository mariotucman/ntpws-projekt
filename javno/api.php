<?php
// Ulaz vlastitog REST API-ja. Adrese su oblika api.php/v1/<resurs>[/<id>[/<podresurs>]].

require __DIR__ . '/../vendor/autoload.php';
require __DIR__ . '/../aplikacija/greske.php';
require __DIR__ . '/../aplikacija/konfiguracija.php';
require __DIR__ . '/../aplikacija/baza.php';
require __DIR__ . '/../aplikacija/sigurnost.php';
require __DIR__ . '/../aplikacija/validacija.php';
require __DIR__ . '/../aplikacija/prikaz.php';
require __DIR__ . '/../aplikacija/api.php';
require __DIR__ . '/../aplikacija/podaci/korisnici.php';
require __DIR__ . '/../aplikacija/podaci/tokeni.php';
require __DIR__ . '/../aplikacija/podaci/kategorije.php';
require __DIR__ . '/../aplikacija/podaci/vijesti.php';
require __DIR__ . '/../aplikacija/podaci/podrucja.php';
require __DIR__ . '/../aplikacija/podaci/slike.php';
require __DIR__ . '/../aplikacija/podaci/lokacije.php';
require __DIR__ . '/../aplikacija/podaci/recenzije.php';
require __DIR__ . '/../aplikacija/podaci/dogadanja.php';
// Provjera i brisanje zajednički su s administracijom (provjeri_vijest(), provjeri_lokaciju(), obrisi_…())
require __DIR__ . '/../aplikacija/stranice/administracija.php';
require __DIR__ . '/../aplikacija/stranice/administracija-lokacija.php';
require __DIR__ . '/../aplikacija/stranice/administracija-dogadanja.php';
require __DIR__ . '/../aplikacija/api/tokeni.php';
require __DIR__ . '/../aplikacija/api/podrucja.php';
require __DIR__ . '/../aplikacija/api/kategorije.php';
require __DIR__ . '/../aplikacija/api/vijesti.php';
require __DIR__ . '/../aplikacija/api/lokacije.php';
require __DIR__ . '/../aplikacija/api/dogadanja.php';

// Greške API-ja vraćaju se kao JSON, a ne kao HTML stranica
set_exception_handler('obradi_gresku_api');

zahtijevaj_https();

// Popis dopuštenih adresa i metoda
$rute = [
    'tokeni' => ['POST' => 'api_token_prijava', 'DELETE' => 'api_token_odjava'],
    'zupanije' => ['GET' => 'api_zupanije_popis'],
    'gradovi-opcine' => ['GET' => 'api_gradovi_opcine_popis'],
    'kategorije' => ['GET' => 'api_kategorije_popis'],
    'vrste-lokacija' => ['GET' => 'api_vrste_lokacija_popis'],
    'lokacije' => ['GET' => 'api_lokacije_popis', 'POST' => 'api_lokacija_dodaj'],
    'lokacije/id' => ['GET' => 'api_lokacija_detalj', 'PATCH' => 'api_lokacija_izmijeni', 'DELETE' => 'api_lokacija_obrisi'],
    'lokacije/id/recenzije' => ['GET' => 'api_recenzije_lokacije'],
    'vrste-dogadanja' => ['GET' => 'api_vrste_dogadanja_popis'],
    'dogadanja' => ['GET' => 'api_dogadanja_popis', 'POST' => 'api_dogadanje_dodaj'],
    'dogadanja/id' => ['GET' => 'api_dogadanje_detalj', 'PATCH' => 'api_dogadanje_izmijeni', 'DELETE' => 'api_dogadanje_obrisi'],
    'vijesti' => ['GET' => 'api_vijesti_popis', 'POST' => 'api_vijest_dodaj'],
    'vijesti/id' => ['GET' => 'api_vijest_detalj', 'PATCH' => 'api_vijest_izmijeni', 'DELETE' => 'api_vijest_obrisi'],
];

api_usmjeri($rute);
