# Testiranje

Aplikacija se provjerava automatskim testovima u [Playwrightu](https://playwright.dev). Testovi provjeravaju stranice u pregledniku i vlastiti REST API (`javno/api.php`) preko Playwrightova HTTP klijenta. Za svaki scenarij u nastavku su zapisani očekivani i dobiveni rezultat.

## Pokretanje

Potrebni su Node.js, PHP (iz XAMPP-a, u `PATH`-u) i pokrenut MySQL.

1. `npm install` i `npx playwright install chromium`
2. Kopirati `.env.primjer` u `.env` i upisati lozinku testnih računa.
3. `npm test`

Izvještaj sa svim koracima i snimkama zaslona za testove koji ne prođu otvara se naredbom `npx playwright show-report`.

### Što se događa pri pokretanju

- Testovi rade nad zasebnom bazom `mjestopis_test`. Prije testova ona se stvara ispočetka iz `baza/shema.sql`, `baza/teritorij.sql` i `baza/testni_podaci.sql` (`testovi/priprema-baze.php`), pa je početno stanje uvijek isto. Skripta odbija raditi nad bazom čiji naziv ne završava na `_test`, pa prava baza `mjestopis` ostaje netaknuta.
- Datoteke s testovima koje mijenjaju bazu ili ovise o točno određenim testnim podacima pune bazu ispočetka i same (`test.beforeAll(napuniBazu)`).
- Playwright pokreće tri PHP poslužitelja (`php -S`) nad mapom `javno/`, svi spojeni na testnu bazu. Razlikuju se samo po načinu rada prognoze (`PROGNOZA_NACIN`):

| Adresa | Način prognoze | Namjena |
|---|---|---|
| `http://127.0.0.1:8081` | `stvarno` | svi testovi osim prognoze |
| `http://127.0.0.1:8082` | `greska` | OpenMeteo ne odgovara |
| `http://127.0.0.1:8083` | `neispravno` | OpenMeteo vraća odgovor bez očekivanih polja |

- Testovi se izvršavaju jedan po jedan, jer dijele istu bazu.

### Datoteke

| Datoteka | Sadržaj |
|---|---|
| `playwright.config.js` | postavke: poslužitelji, testna baza, preglednik |
| `testovi/priprema.js`, `testovi/priprema-baze.php` | punjenje testne baze |
| `testovi/pomocno.js` | testni računi, prijava kroz obrazac i prijava na API |
| `testovi/prognoza-predmemorija.php` | sprema izmišljenu raniju prognozu u testnu bazu |
| `testovi/*.spec.js` | testovi (popis po scenarijima u nastavku) |

### Testni računi

Računi su iz `baza/testni_podaci.sql` i svi imaju istu lozinku.

| Email | Uloga |
|---|---|
| `admin@mjestopis.test` | administrator |
| `urednik1@mjestopis.test` (Ivan Urednik) | urednik |
| `urednik2@mjestopis.test` (Petra Urednica) | urednik |
| `korisnik@mjestopis.test` (Marko Turist) | registrirani korisnik |
| `neaktivan@mjestopis.test` | registrirani korisnik, deaktiviran |

## Rezultati

Pri zadnjem pokretanju (Playwright 1.65.1, Chromium, PHP 8.5.12) **prošlo je svih 78 testova**.

| # | Scenarij | Testova | Datoteka | Rezultat |
|---|---|---|---|---|
| 1 | Registracija s valjanim i nevaljanim podacima | 3 | `registracija.spec.js` | prošlo |
| 2 | Registracija već postojeće e-mail adrese | 2 | `registracija.spec.js` | prošlo |
| 3 | Prijava s ispravnom i pogrešnom lozinkom | 5 | `prijava.spec.js` | prošlo |
| 4 | Pristup administraciji bez prijave | 6 | `ovlasti.spec.js` | prošlo |
| 5 | Urednik mijenja tuđu vijest | 3 + 2 (API) | `ovlasti.spec.js`, `api.spec.js` | prošlo |
| 6 | Korisnik mijenja vlastitu ulogu | 3 | `ovlasti.spec.js` | prošlo |
| 7 | Stvaranje, uređivanje, objavljivanje i brisanje vijesti | 2 | `vijesti-uredivanje.spec.js` | prošlo |
| 8 | Javni dohvat neobjavljene vijesti | 5 | `javni-prikaz.spec.js` | prošlo |
| 9 | Pretraživanje bez pronađenih rezultata | 4 | `javni-prikaz.spec.js` | prošlo |
| 10 | API zahtjev s nevaljanim podacima | 6 | `api.spec.js` | prošlo |
| 11 | API zahtjev bez potrebnih ovlasti | 5 | `api.spec.js` | prošlo |
| 12 | Dohvat nepostojećeg zapisa | 5 + 6 (API) | `javni-prikaz.spec.js`, `api.spec.js` | prošlo |
| 13 | Nedostupnost vanjskog API-ja | 3 | `prognoza.spec.js` | prošlo |
| 14 | Prijenos nedopuštene datoteke | 6 | `prijenos.spec.js` | prošlo |
| 15 | Prikaz aplikacije na mobilnom uređaju | 11 | `mobitel.spec.js` | prošlo |
| | Početna stranica (osnovna provjera) | 1 | `pocetna.spec.js` | prošlo |

U nastavku je za svaki scenarij navedeno što je provjereno i što se očekuje. Test prolazi samo ako je dobiveni rezultat jednak očekivanom, pa je dobiveni rezultat zapisan ispod svake tablice. Kad bi test pao, tamo bi se upisalo što se stvarno dogodilo.

### 1. Registracija s valjanim i nevaljanim podacima

| Slučaj | Očekivano |
|---|---|
| Ime, email `nova@mjestopis.test`, lozinka od 10 znakova, ista ponovljena | preusmjeravanje na prijavu s porukom „Račun je napravljen. Sada se možeš prijaviti.”; prijava novim računom radi; uloga je „Registrirani korisnik” |
| Prazan obrazac | ostaje na registraciji; uz polja „Upiši ime.”, „Upiši email.”, „Lozinka mora imati najmanje 8 znakova.”; polje Ime označeno crvenim okvirom |
| Email bez @, lozinka od 6 znakova, ponovljena lozinka drukčija | „Email nije ispravan.”, „Lozinka mora imati najmanje 8 znakova.”, „Lozinke se ne podudaraju.”; nema greške uz ime; ime i email ostaju upisani, a lozinka se ne vraća |

**Dobiveno:** sva 3 testa su prošla, ponašanje je kao očekivano.

### 2. Registracija već postojeće e-mail adrese

| Slučaj | Očekivano |
|---|---|
| `urednik1@mjestopis.test` | „Račun s tim emailom već postoji.”, račun se ne stvara |
| `UREDNIK1@MJESTOPIS.TEST` (velika slova) | ista poruka, jer email nije osjetljiv na velika i mala slova |

**Dobiveno:** oba testa su prošla, ponašanje je kao očekivano.

### 3. Prijava s ispravnom i pogrešnom lozinkom

| Slučaj | Očekivano |
|---|---|
| Ispravna lozinka | preusmjeravanje na početnu, „Dobro došao, Marko Turist!”, ime u zaglavlju, stavka „Moj plan” |
| Pogrešna lozinka | „Pogrešan email ili lozinka.”, korisnik nije prijavljen; email ostaje upisan, lozinka se ne vraća |
| Nepostojeći email | ista poruka kao za pogrešnu lozinku (ne otkriva se postoji li račun) |
| Deaktiviran račun, ispravna lozinka | „Ovaj račun je deaktiviran.”, korisnik nije prijavljen |
| Odjava | „Odjavljen si.”; stranica profila ponovno traži prijavu |
| API: `POST /v1/tokeni` s pogrešnom lozinkom | 401 „Pogrešan email ili lozinka.” |

**Dobiveno:** svih 5 testova je prošlo, ponašanje je kao očekivano.

### 4. Pristup administraciji bez prijave

| Slučaj | Očekivano |
|---|---|
| Posjetitelj otvara `admin-vijesti`, `admin-vijest`, `admin-lokacije`, `admin-korisnici` | preusmjeravanje na prijavu s porukom „Za ovu stranicu se prvo prijavi.” |
| Registrirani korisnik otvara `admin-vijesti` | nema stavke „Administracija”; ručno upisana adresa daje 403 „Nemaš ovlasti za ovu stranicu.” |
| Urednik otvara `admin-korisnici` | 403 „Nemaš ovlasti za ovu stranicu.” |

**Dobiveno:** svih 6 testova je prošlo, ponašanje je kao očekivano.

### 5. Urednik mijenja tuđu vijest

Ivan Urednik pokušava mijenjati vijest „Zlatni rat zaštićen od erozije”, čija je autorica Petra Urednica. Zahtjevi poslani mimo obrasca nose ispravan CSRF token, pa se odbijaju zbog ovlasti, a ne zbog tokena.

| Slučaj | Očekivano |
|---|---|
| Otvaranje obrasca za uređivanje | 403 „Možeš uređivati samo svoje vijesti.” |
| POST izmjene mimo obrasca | 403 „Možeš uređivati samo svoje vijesti.”; naslov vijesti ostaje isti |
| POST brisanja | 403 „Možeš brisati samo svoje vijesti.”; vijest i dalje postoji |
| API: `PATCH` i `DELETE /v1/vijesti/4` s tokenom urednika | 403 „Možeš mijenjati samo svoje vijesti.”; vijest ostaje ista |
| API: `PATCH /v1/vijesti/4` s tokenom administratora (usporedba) | 200, administrator smije mijenjati sve vijesti |

**Dobiveno:** svih 5 testova je prošlo, ponašanje je kao očekivano.

### 6. Korisnik mijenja vlastitu ulogu

| Slučaj | Očekivano |
|---|---|
| Registrirani korisnik šalje obrazac profila s dodanim poljima `uloga=administrator` i `uloga_id=3` | profil se spremi, ali dodana polja se zanemaruju; uloga ostaje „Registrirani korisnik”, nema stavke „Administracija” |
| Registrirani korisnik šalje POST na `admin-korisnik` | 403 „Nemaš ovlasti za ovu stranicu.”; uloga se ne mijenja |
| Administrator otvara i šalje promjenu vlastitog računa | 403 „Ne možeš mijenjati vlastitu ulogu ni deaktivirati vlastiti račun.”; ostaje administrator |

**Dobiveno:** sva 3 testa su prošla, ponašanje je kao očekivano.

### 7. Stvaranje, uređivanje, objavljivanje i brisanje vijesti

Ivan Urednik prolazi kroz cijeli tijek. Sadržaj se upisuje u Quill editor.

| Korak | Očekivano |
|---|---|
| Prazan obrazac | „Upiši naslov vijesti.”, „Upiši sažetak vijesti.”, „Odaberi kategoriju.”, „Upiši sadržaj vijesti.”; vijest se ne sprema |
| Stvaranje nacrta | „Vijest „…” je spremljena kao nacrt.”; u tablici status Nacrt i autor Ivan Urednik |
| Nacrt javno | nema ga na popisu vijesti; adresa vijesti daje 404 |
| Uređivanje | obrazac prikazuje postojeći naslov; novi naslov i sadržaj se spremaju |
| Objavljivanje | „Vijest „…” je objavljena.”; vidi se na javnom popisu i na svojoj stranici s novim sadržajem |
| Brisanje | stranica traži potvrdu; „Vijest „…” je obrisana.”; nema je u tablici, adresa daje 404 |

**Dobiveno:** oba testa su prošla, ponašanje je kao očekivano.

### 8. Javni dohvat neobjavljene vijesti

| Slučaj | Očekivano |
|---|---|
| Nacrt (vijest id 6) na adresi i na popisu | 404 „Stranica nije pronađena”; nema ga na popisu |
| Zakazana vijest (id 7, objava u budućnosti) | 404; nema je na popisu |
| API: `GET /v1/vijesti/6` i `/7` bez tokena | 404 „Vijest ne postoji.”, isto kao za nepostojeću vijest; nema ih ni u `GET /v1/vijesti` |
| API: `GET /v1/vijesti/6` s tokenom autora (usporedba) | 200, status `nacrt` |
| Skrivena lokacija (id 11) i skriveno događanje (id 27) | 404 |

**Dobiveno:** svih 5 testova je prošlo, ponašanje je kao očekivano.

### 9. Pretraživanje bez pronađenih rezultata

Traži se pojam `xyzzyqwerty`.

| Slučaj | Očekivano |
|---|---|
| Obrazac pretrage vijesti (JavaScript dohvaća rezultate iz API-ja) | odgovor API-ja 200; „Nema objavljenih vijesti za odabrani filtar.”, nema kartica; pojam je u adresi |
| Otvorena adresa `vijesti&trazi=…` | ista poruka; pojam ostaje u polju; vidi se „Poništi filtar” |
| Pretraga lokacija | „Nema lokacija za odabrani filtar.” |
| API: `GET /v1/vijesti?trazi=…` | 200, prazan popis, `ukupno: 0` |

**Dobiveno:** sva 4 testa su prošla, ponašanje je kao očekivano.

### 10. API zahtjev s nevaljanim podacima

Zahtjevi se šalju s tokenom urednika.

| Slučaj | Očekivano |
|---|---|
| `POST /v1/vijesti` s primjerom `aplikacija/api/sheme/primjeri/vijest-nova-nevaljana.json` | 400 „Neispravan unos.” s greškom za svih 8 polja (npr. `naslov`: „Ne smije biti prazno.”, `sazetak`: „Obavezno polje.”, `autor_id`: „Polje nije dopušteno.”) |
| Ispravno tijelo s nepostojećom kategorijom | 400, `kategorija_id`: „Kategorija ne postoji.” |
| Tijelo koje nije ispravan JSON | 400 „Tijelo zahtjeva nije ispravan JSON.” |
| Tijelo poslano kao obrazac | 415 „Tijelo zahtjeva mora biti JSON (Content-Type: application/json).” |
| `GET /v1/vijesti?stranica=prva&po_stranici=500` | 400 „Neispravni parametri upita.” s porukom za oba parametra |
| Primjer `vijest-nova-valjana.json` (usporedba), zatim `PATCH` s praznim naslovom | 201 sa zaglavljem `Location`; izmjena 400, vijest ostaje ista; brisanje 204 |

**Dobiveno:** svih 6 testova je prošlo, ponašanje je kao očekivano.

Svaka greška API-ja ima isti oblik, `{"greska": {"status", "poruka", "polja"?}}`, i zaglavlje `Content-Type: application/json; charset=utf-8`.

### 11. API zahtjev bez potrebnih ovlasti

| Slučaj | Očekivano |
|---|---|
| `POST /v1/vijesti` bez tokena | 401 sa zaglavljem `WWW-Authenticate: Bearer` |
| Izmišljeni token | 401 |
| Registrirani korisnik: `POST /v1/vijesti` i `POST /v1/lokacije` | 403 „Nemaš ovlasti za ovu radnju.” |
| Urednik: tuđa vijest | 403 (vidi scenarij 5) |
| Token nakon odjave (`DELETE /v1/tokeni`) | odjava 204, a isti token zatim daje 401 |

**Dobiveno:** svih 5 testova je prošlo, ponašanje je kao očekivano.

### 12. Dohvat nepostojećeg zapisa

| Slučaj | Očekivano |
|---|---|
| Vijest, lokacija i događanje s id 99999 | 404 „Stranica nije pronađena” |
| Nepoznata stranica `stranica=ne-postoji` | 404 |
| Urednik otvara uređivanje vijesti id 99999 | 404 |
| API: `GET /v1/vijesti`, `/lokacije`, `/dogadanja` s id 99999 | 404 „Vijest ne postoji.”, „Lokacija ne postoji.”, „Događanje ne postoji.” |
| API: `PATCH` i `DELETE /v1/vijesti/99999` | 404 „Vijest ne postoji.” |
| API: `v1/nepostoji`, `v2/vijesti`, `v1/vijesti/abc` | 404 „Tražena adresa ne postoji.” |
| API: `PUT /v1/vijesti` | 405 sa zaglavljem `Allow: GET, POST` |

**Dobiveno:** svih 11 testova je prošlo, ponašanje je kao očekivano.

### 13. Nedostupnost vanjskog API-ja

Kvar OpenMeteo servisa glume testni načini prognoze na poslužiteljima 8082 i 8083. Provjerava se stranica lokacije, koja prikazuje prognozu za svoj grad.

| Slučaj | Očekivano |
|---|---|
| Servis ne odgovara, prognoze nema u predmemoriji (Split) | stranica radi (200); „Prognoza trenutno nije dostupna.”, bez kartica; u `zapisi/greske.log` je „[TESTNI NAČIN greska] Prognoza za Split (id 474): zahtjev nije uspio (servis ne odgovara)” |
| Servis ne odgovara, postoji prognoza od prije dva sata (Zagreb) | prikazuje se zadnja uspješno dohvaćena prognoza (7 dana) s porukom „Prognoza se trenutno ne može osvježiti, prikazani su zadnji podaci.” |
| Odgovor bez očekivanih polja (Bol) | stranica radi; „Prognoza trenutno nije dostupna.”; u logu je „odgovor nema očekivanu strukturu” |

**Dobiveno:** sva 3 testa su prošla, ponašanje je kao očekivano.

### 14. Prijenos nedopuštene datoteke

Urednik šalje obrazac nove vijesti s ispravnim ostalim poljima i datotekom u polju Slika.

| Datoteka | Očekivano |
|---|---|
| PHP skripta nazvana `slika.jpg`, a preglednik je šalje kao `image/jpeg` | „Dopuštene su samo slike JPEG, PNG i WebP.” (vrsta se čita iz sadržaja datoteke) |
| Tekstualna datoteka `.txt` | ista poruka |
| GIF slika | ista poruka |
| Oštećena slika (početak JPEG-a, a dalje ništa) | „Datoteka nije ispravna slika.” |
| Slika veća od 5 MB | „Slika može imati najviše 5 MB.” |
| Ispravna PNG slika (usporedba) | vijest se sprema sa slikom; brisanjem vijesti briše se i datoteka slike |

**Dobiveno:** svih 6 testova je prošlo, ponašanje je kao očekivano.

Kod svake odbijene datoteke polje Slika je označeno crvenim okvirom, ostala polja ostaju upisana, vijest nije spremljena, a u mapi `prijenosi/` nije nastala nova datoteka.

### 15. Prikaz aplikacije na mobilnom uređaju

Zaslon 375 × 667 px s dodirom.

| Slučaj | Očekivano |
|---|---|
| Početna, lokacije, lokacija, događanja, vijesti, vijest, registracija | sadržaj nije širi od zaslona (nema vodoravnog pomicanja) |
| Izbornik | skriven iza gumba; dodir ga otvara (vide se stavke i račun); poveznica vodi na stranicu; Escape ga zatvara |
| Prijava kroz mobilni izbornik | otvara se stranica prijave koja stane u širinu zaslona |
| Administracija vijesti i obrazac vijesti | stranica stane u širinu zaslona; tablica se pomiče unutar svog okvira (`overflow-x: auto`) |

**Dobiveno:** svih 11 testova je prošlo, ponašanje je kao očekivano.

## Ograničenja

- Testovi uređivanja vijesti i prijenosa datoteka učitavaju Quill editor s CDN-a (jsdelivr), pa trebaju internet.
- Mape `prijenosi/` i `zapisi/` zajedničke su s aplikacijom. Test prijenosa broji datoteke u `prijenosi/`, pa ne smije teći istodobno s ručnim prijenosom slika.
- Testovi uvijek pokreću vlastite poslužitelje. Ako portove 8081–8083 već drži drugi postupak (npr. Playwright ekstenzija u VS Codeu), `npm test` javlja da je adresa zauzeta.
