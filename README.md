# Mjestopis

Turistički vodič po Hrvatskoj. Podaci o tome što posjetiti raspršeni su po stranicama turističkih zajednica, društvenim mrežama i kartama, a Mjestopis ih okuplja na jednom mjestu: lokacije, događanja, vijesti i vremensku prognozu za svih 556 gradova i općina.

Aplikacija je napisana u PHP-u, MySQL-u, SCSS-u i JavaScriptu. Ima i vlastiti REST API.

## Sadržaj

- [Mogućnosti](#mogućnosti)
- [Korisničke uloge](#korisničke-uloge)
- [Tehnologije i biblioteke](#tehnologije-i-biblioteke)
- [Postavljanje](#postavljanje)
- [Struktura projekta](#struktura-projekta)
- [Baza podataka](#baza-podataka)
- [Sigurnost](#sigurnost)
- [REST API](#rest-api)
- [Vanjski servis: Open-Meteo](#vanjski-servis-open-meteo)
- [Testiranje](#testiranje)
- [Korištenje AI alata](#korištenje-ai-alata)

## Mogućnosti

**Javni dio**
- **Početna:** istaknute lokacije i događanja, najnovije vijesti i brzi odabir vrste lokacije.
- **Lokacije** (znamenitosti, muzeji, plaže, parkovi, staze, vidikovci…): filtri po županiji, gradu ili općini i vrsti, pretraga i straničenje. Detalj lokacije ima galeriju, radno vrijeme, prognozu za 7 dana, prosjek ocjena i recenzije.
- **Događanja:** nadolazeća događanja grupirana po danu, s filtrima po području, vrsti i razdoblju. Za događanja na otvorenom prikazuje se prognoza za dane održavanja.
- **Vijesti:** filtri po području i kategoriji te pretraga. Filtriranje i straničenje rade bez ponovnog učitavanja stranice, preko vlastitog API-ja.
- **Vremenska prognoza:** dolazi s [Open-Meteo](https://open-meteo.com) API-ja i čuva se sat vremena po gradu. Ako servis ne radi, prikazuje se zadnja uspješno dohvaćena prognoza, a stranica radi i bez nje.

**Registrirani korisnik**
- profil i promjena lozinke;
- recenzije lokacija (ocjena 1–5 i komentar), jedna po lokaciji;
- **Moj plan:** planovi putovanja po danima, s lokacijama i događanjima iz cijele Hrvatske i s prognozom za svaki dan.

**Administracija (CMS)**

Što tko smije, opisano je u odjeljku [Korisničke uloge](#korisničke-uloge).

- Vijesti se pišu u editoru [Quill](https://quilljs.com), imaju sliku, kategoriju i područje te status nacrt, objavljeno (i zakazano za kasnije) ili povučeno.
- Lokacije imaju više fotografija, koordinate, radno vrijeme po danima i oznaku „istaknuto”.
- Brisanje uvijek traži potvrdu.

## Korisničke uloge

| Uloga | Što smije |
|---|---|
| Posjetitelj (bez prijave) | pregled objavljenih vijesti, lokacija, događanja, vidljivih recenzija i prognoze; registracija i prijava |
| Registrirani korisnik | sve što i posjetitelj, uz profil i promjenu lozinke, recenzije lokacija (jedna po lokaciji, uz brisanje vlastite) i planove putovanja |
| Urednik | izrada i uređivanje **vlastitih** vijesti; dodavanje, uređivanje i brisanje svih lokacija i događanja; skrivanje i prikazivanje recenzija; profil, lozinka i planovi |
| Administrator | sve što i urednik, uz **sve** vijesti, kategorije, vrste lokacija i događanja te korisnike: pregled, promjena uloge, aktivacija i deaktivacija računa |

- Registracijom se uvijek dobiva uloga registriranog korisnika. Ulogu mijenja samo administrator, i to ne svoju.
- Deaktivirani korisnik se ne može prijaviti, a ako je već prijavljen, odjavljuje se na sljedećem zahtjevu. Njegovi API tokeni prestaju vrijediti.
- Ovlasti se provjeravaju na poslužitelju za svaku radnju i svaki zapis, i u aplikaciji i u API-ju (vidi [Sigurnost](#sigurnost)).

## Tehnologije i biblioteke

| Što | Za što se koristi |
|---|---|
| PHP 8.4+ | cijela aplikacija |
| MySQL 8 / MariaDB 10.11 | baza podataka |
| [symfony/html-sanitizer](https://symfony.com/doc/current/html_sanitizer.html) (Composer) | čišćenje HTML-a vijesti prije spremanja |
| [opis/json-schema](https://opis.io/json-schema/) (Composer) | provjera tijela API zahtjeva prema JSON Schemi |
| [Quill](https://quilljs.com) 2.0.3 (CDN) | editor sadržaja vijesti |
| [Sass](https://sass-lang.com) (npm) | prevođenje vlastitog SCSS-a u `javno/css/stil.css` |
| [Playwright](https://playwright.dev) (npm) | automatski testovi stranica i API-ja |
| [Open-Meteo](https://open-meteo.com) | vremenska prognoza |
| [Lucide](https://lucide.dev) | ikone vremena |
| Roboto (Google Fonts) | pismo |

Popis županija, gradova i općina preuzet je od Državnog zavoda za statistiku.

## Postavljanje

### Potrebno

- PHP 8.4
- MySQL 8 ili MariaDB 10.11
- [Composer](https://getcomposer.org) i [Node.js](https://nodejs.org)

### Koraci

1. **Preuzimanje i ovisnosti**

   ```sh
   git clone https://github.com/mariotucman/ntpws-projekt.git
   cd ntpws-projekt
   composer install
   npm install
   npm run scss
   ```

2. **Baza.** Datoteke se uvoze ovim redom, u phpMyAdminu ili iz naredbenog retka. Prva stvara bazu `mjestopis`.

   ```sh
   mysql -u root -p < baza/shema.sql
   mysql -u root -p < baza/teritorij.sql
   mysql -u root -p < baza/testni_podaci.sql
   php baza/fotografije.php
   ```

   `testni_podaci.sql` puni bazu izmišljenim sadržajem i testnim računima (vidi [Testni računi](#testni-računi)). `fotografije.php` kopira fotografije lokacija, vijesti i događanja iz `testni-podaci/fotografije/` u mapu `prijenosi/`, gdje ih aplikacija traži.

3. **Konfiguracija.** Kopirati `aplikacija/konfiguracija-primjer.php` u `aplikacija/konfiguracija.php` i upisati podatke za spajanje na bazu. Datoteka `konfiguracija.php` nije u gitu jer sadrži lozinku.

4. **Web poslužitelj.** Korijen stranice (DocumentRoot) mora biti mapa **`javno/`**, a ne korijen projekta. Tako se izvana ne može doći do koda, konfiguracije, logova ni prenesenih slika. Primjer za Apache (XAMPP, `httpd-vhosts.conf`):

   ```apache
   Listen 8080
   <VirtualHost *:8080>
       DocumentRoot "C:/putanja/do/ntpws-projekt/javno"
       <Directory "C:/putanja/do/ntpws-projekt/javno">
           Require all granted
       </Directory>
   </VirtualHost>
   ```

   Za brzo isprobavanje dovoljan je i ugrađeni PHP poslužitelj: `php -S localhost:8080 -t javno`.

5. Aplikacija je na `http://localhost:8080`. `.htaccess` nije potreban.

Aplikacija u mapi `zapisi/` vodi log grešaka, a u mapi `prijenosi/` sprema slike. Obje mape stvara sama, pa PHP mora imati pravo pisanja u korijen projekta.

### Javna instalacija

- U `konfiguracija.php` postaviti `HTTPS_ADRESA` (npr. `'https://mjestopis.hr'`). Svaki HTTP zahtjev tada se preusmjerava na HTTPS, a preglednik dobiva zaglavlje `Strict-Transport-Security`.
- **Ne uvoziti `baza/testni_podaci.sql`** (ni pokretati `baza/fotografije.php`). Testni računi imaju lozinku koja je poznata izvan produkcije.
- Bez testnih podataka nema ni administratora. Prvi administrator se registrira kroz aplikaciju, a zatim mu se uloga mijenja u bazi:

  ```sql
  UPDATE korisnici SET uloga_id = (SELECT id FROM uloge WHERE oznaka = 'administrator')
  WHERE email = 'admin@primjer.hr';
  ```

- `PROGNOZA_NACIN` ostaje `'stvarno'`. Vrijednosti `'greska'` i `'neispravno'` služe samo za demonstraciju kvara prognoze.

### Testni računi

Svi računi iz `baza/testni_podaci.sql` imaju istu lozinku, koja nije u repozitoriju.

| Email | Uloga |
|---|---|
| `admin@mjestopis.test` | administrator |
| `urednik1@mjestopis.test`, `urednik2@mjestopis.test` | urednik |
| `korisnik@mjestopis.test`, `korisnik2@mjestopis.test` … `korisnik7@mjestopis.test` | registrirani korisnik |
| `neaktivan@mjestopis.test` | deaktiviran račun |

## Struktura projekta

| Mapa | Sadržaj |
|---|---|
| `javno/` | jedino što je dostupno izvana: `index.php` (ulaz stranica), `api.php` (ulaz API-ja), `css/`, `js/`, `img/` |
| `aplikacija/` | konfiguracija, baza, sigurnost, autentifikacija, validacija i prikaz |
| `aplikacija/stranice/` | funkcije stranica (jedna funkcija po adresi `index.php?stranica=…`) |
| `aplikacija/podaci/` | upiti nad bazom, po tablicama |
| `aplikacija/api/` | funkcije API-ja i JSON Sheme |
| `aplikacija/servisi/` | prognoza (Open-Meteo) |
| `predlosci/` | HTML predlošci; `izgled.php` je zajednički okvir, a `dijelovi/` su dijelovi koji se ponavljaju |
| `scss/` | stilovi (BEM, nazivi klasa na hrvatskom) |
| `baza/` | shema, teritorij i testni podaci |
| `testovi/` | Playwright testovi |
| `testni-podaci/` | neispravan odgovor Open-Meteo API-ja za testni način prognoze i fotografije lokacija, vijesti i događanja za testne podatke (autori i licence su u `fotografije/README.md`) |
| `dokumentacija/` | ER dijagram |

Sve stranice prolaze kroz `javno/index.php`, a adrese su oblika `index.php?stranica=lokacija&id=5`. U `index.php` je popis dopuštenih stranica, a svaka nepoznata daje 404.

## Baza podataka

![ER dijagram](dokumentacija/er-dijagram.png)

Glavne tablice:
- `korisnici` i `uloge`;
- `zupanije` i `gradovi_opcine` (fiksni popis DZS-a);
- `vijesti` i `kategorije`;
- `lokacije`, `vrste_lokacija`, `fotografije_lokacija` i `recenzije`;
- `dogadanja` i `vrste_dogadanja`;
- `planovi` i `stavke_plana`;
- `slike` (slike vijesti i događanja), `predmemorija_prognoze` i `api_tokeni`.

Strani ključevi, jedinstvenosti i `CHECK` ograničenja čuvaju ispravnost podataka i u samoj bazi. Primjeri: email je jedinstven bez obzira na velika i mala slova, a jedan korisnik ima najviše jednu recenziju po lokaciji.

## Sigurnost

- **Lozinke** se spremaju samo kao hash (`password_hash`, bcrypt). Prijava daje istu poruku za nepostojeći email i za pogrešnu lozinku.
- **Sesija:**
  - kolačić je `HttpOnly` i `SameSite=Lax`, a preko HTTPS-a i `Secure`;
  - ID sesije se mijenja pri prijavi i promjeni lozinke;
  - odjava uništava sesiju i briše kolačić;
  - korisnik se na svakom zahtjevu čita iz baze, pa deaktivacija računa odmah odjavljuje.
- **CSRF:** svaki obrazac koji šalje POST nosi tajni token sesije, a POST bez ispravnog tokena dobiva 403. Odjava je moguća samo POST-om.
- **Ovlasti** se uvijek provjeravaju na poslužitelju, ne samo skrivanjem gumba:
  - posjetitelj se šalje na prijavu, a korisnik bez uloge dobiva 403;
  - urednik može mijenjati samo svoje vijesti;
  - administrator ne može promijeniti vlastitu ulogu;
  - uloga se ne može promijeniti kroz profil.
- **SQL injection:** svi upiti su pripremljeni (`mysqli_prepare`) s vezanim parametrima.
- **XSS:** sav ispis prolazi kroz `htmlspecialchars` (funkcija `e()`). HTML iz editora vijesti čisti se Symfony HtmlSanitizerom prije spremanja, pa ostaju samo dopuštene oznake.
- **Prijenos slika:**
  - najviše 5 MB;
  - vrsta se čita iz sadržaja datoteke, a ne iz naziva, pa su dopušteni samo JPEG, PNG i WebP;
  - slika se učitava i sprema ispočetka kroz GD, čime nestaje sve što nije slika;
  - sprema se pod nasumičnim nazivom u `prijenosi/`, izvan javne mape, a poslužuje se kroz `index.php?stranica=slika`, koji provjerava smije li posjetitelj vidjeti sliku.
- **Greške:** korisnik vidi samo općenitu poruku (API vraća JSON 500), a detalji idu u `zapisi/greske.log`. `display_errors` je isključen.
- **HTTPS:** na javnoj instalaciji preusmjeravanje na HTTPS i HSTS, uz adresu iz konfiguracije, a ne iz zaglavlja `Host`.
- **API tokeni:** u bazi je samo SHA-256 sažetak tokena. Token vrijedi 24 sata i briše se odjavom.
- **Tajni podaci:** `konfiguracija.php` i `.env` (lozinka testnih računa za testove) nisu u gitu, a u repozitoriju su samo predlošci `konfiguracija-primjer.php` i `.env.primjer`.

## REST API

Cijela dokumentacija, s parametrima, primjerima zahtjeva i odgovora te greškama za svaku krajnju točku, je u [aplikacija/api/README.md](aplikacija/api/README.md).

Ulaz je `javno/api.php`, a adrese su oblika `api.php/v1/<resurs>[/<id>]`. Odgovori su uvijek JSON:
- uspjeh: `{"podaci": …}`, a na popisima i `"stranicenje"`;
- greška: `{"greska": {"status": 400, "poruka": "…", "polja": {…}}}`.

| Adresa | Metode | Prijava |
|---|---|---|
| `/v1/tokeni` | `POST` prijava (email i lozinka daju token), `DELETE` odjava | `DELETE` traži token |
| `/v1/kategorije`, `/v1/zupanije`, `/v1/gradovi-opcine`, `/v1/vrste-lokacija`, `/v1/vrste-dogadanja` | `GET` | ne |
| `/v1/vijesti`, `/v1/vijesti/{id}` | `GET`, `POST`, `PATCH`, `DELETE` | izmjene: urednik ili administrator |
| `/v1/lokacije`, `/v1/lokacije/{id}`, `/v1/lokacije/{id}/recenzije` | `GET`, `POST`, `PATCH`, `DELETE` | izmjene: urednik ili administrator |
| `/v1/dogadanja`, `/v1/dogadanja/{id}` | `GET`, `POST`, `PATCH`, `DELETE` | izmjene: urednik ili administrator |

- Token se šalje u zaglavlju `Authorization: Bearer <token>`.
- Tijela `POST` i `PATCH` zahtjeva provjeravaju se prema JSON Schemama iz `aplikacija/api/sheme/`, a primjeri valjanog i nevaljanog tijela su u `aplikacija/api/sheme/primjeri/`.
- Statusi: 400 neispravan unos, 401 bez prijave, 403 bez ovlasti, 404 ne postoji ili nije objavljeno, 405 nedopuštena metoda (uz zaglavlje `Allow`), 415 tijelo koje nije JSON.

## Vanjski servis: Open-Meteo

Vremenska prognoza dolazi s [Open-Meteo](https://open-meteo.com) API-ja. Servis je besplatan, ne treba API ključ, a podaci su pod licencom CC BY 4.0, pa se uz svaku prognozu navodi izvor. Kod je u `aplikacija/servisi/prognoza.php`.

**Gdje se koristi:** detalj lokacije (7 dana), detalj događanja na otvorenom (dani održavanja) i plan putovanja (svaki dan plana).

**Zahtjev:** PHP preko cURL-a šalje `GET` na `https://api.open-meteo.com/v1/forecast` s koordinatama sjedišta grada ili općine:

```
?latitude=43.50891&longitude=16.43915&timezone=Europe/Zagreb&forecast_days=16
&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max
```

**Odgovor:** iz JSON-a se čita samo polje `daily`, u kojem je za svaku veličinu jedan niz vrijednosti po danu. Iz njega nastaje popis dana s datumom, opisom i ikonom vremena (prema WMO kodu), najvišom i najnižom temperaturom, vjerojatnošću oborina i vjetrom.

**Predmemorija:** prognoza se sprema u tablicu `predmemorija_prognoze`, jedan zapis po gradu ili općini, i vrijedi sat vremena. Svi posjetitelji Splita u tom satu dobivaju istu prognozu bez novog poziva. Uz prognozu se uvijek piše kad je dohvaćena („ažurirano u 14:05”).

**Obrada grešaka:**

| Situacija | Što aplikacija radi |
|---|---|
| Servis vraća ispravne podatke | prognoza se sprema u predmemoriju i prikazuje |
| Servis ne odgovara (timeout od 5 s, greška mreže) ili vraća HTTP status koji nije 200 | greška se zapisuje u `zapisi/greske.log`. Ako postoji ranije dohvaćena prognoza, prikazuje se uz poruku da se ne može osvježiti, a novi pokušaj je tek za 10 minuta, da stranice ne čekaju timeout jedna za drugom. Ako je nema, piše „Prognoza trenutno nije dostupna.” |
| Odgovor nije JSON ili nema očekivana polja | svako polje i svaka vrijednost provjeravaju se prije uporabe (npr. „nedostaje daily.temperature_2m_min”), razlog ide u log, a dalje se postupa kao kad servis ne odgovara |

Ostatak stranice uvijek se prikazuje normalno. Korisnik ne vidi tehničke detalje greške.

**Demonstracija kvara:** konstanta `PROGNOZA_NACIN` u `konfiguracija.php` ima tri vrijednosti:
- `'stvarno'` je pravi API;
- `'greska'` glumi servis koji ne odgovara;
- `'neispravno'` umjesto odgovora API-ja čita `testni-podaci/openmeteo/neispravno.json`, odgovor bez očekivanih polja.

U oba testna načina stranica jasno javlja da je uključen testni način, a zapisi u logu počinju s `[TESTNI NAČIN …]`.

## Testiranje

Aplikacija i API provjeravaju se automatskim testovima u Playwrightu, nad zasebnom testnom bazom:

```sh
npm test
```

Upute za pokretanje i očekivani i dobiveni rezultat za svaki scenarij su u [testovi/README.md](testovi/README.md).

## Korištenje AI alata

Pri izradi je korišten **Claude Code** za:
- planiranje aplikacije i podjelu posla na korake;
- pisanje i doradu dijelova koda (PHP, SQL, SCSS, JavaScript) prema mojim uputama i pravilima projekta;
- otklanjanje pogrešaka;
- pisanje automatskih testova u Playwrightu;
- izradu ER dijagrama i dijelova dokumentacije.

Sav kod sam pregledao, isprobao i prilagodio projektu, a ispravnost provjeravaju i automatski testovi. U AI alat nisu unošene stvarne lozinke, API ključevi ni osobni podaci korisnika. Svi podaci u bazi su izmišljeni.
