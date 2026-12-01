# REST API Mjestopisa

Vlastiti API za vijesti, lokacije, događanja i šifrarnike. Kod je u ovoj mapi, a ulaz je `javno/api.php`.

Javna stranica *Vijesti* dohvaća vijesti preko ovog API-ja (`javno/js/vijesti.js`). Filtriranje i straničenje rade bez ponovnog učitavanja stranice.

## Sadržaj

- [Osnove](#osnove)
- [Pregled krajnjih točaka](#pregled-krajnjih-točaka)
- [Tokeni (prijava i odjava)](#tokeni)
- [Šifrarnici](#šifrarnici)
- [Vijesti](#vijesti)
- [Lokacije](#lokacije)
- [Događanja](#događanja)
- [JSON Schema](#json-schema)

## Osnove

**Adresa:** `http://localhost:8080/api.php/v1/<resurs>[/<id>]`. U primjerima je `$API` skraćenica za `http://localhost:8080/api.php/v1`.

**Format:** zahtjevi i odgovori su JSON (`Content-Type: application/json; charset=utf-8`). Datumi su u obliku ISO 8601 / RFC 3339, npr. `2026-12-18T19:30:00+01:00`.

**Uspješan odgovor:**

```json
{ "podaci": { … } }
```

Popisi uz `podaci` imaju i `stranicenje`:

```json
{
    "podaci": [ … ],
    "stranicenje": { "stranica": 1, "po_stranici": 10, "ukupno": 24, "broj_stranica": 3 }
}
```

**Greška:** uvijek ista struktura. `polja` postoji samo kod neispravnog unosa i ima poruku za svako neispravno polje.

```json
{ "greska": { "status": 400, "poruka": "Neispravan unos.", "polja": { "naslov": "Ne smije biti prazno." } } }
```

**Prijava:** izmjene traže token koji se dobiva na [`POST /v1/tokeni`](#post-v1tokeni) i šalje u zaglavlju:

```
Authorization: Bearer <token>
```

Token vrijedi 24 sata. Korisnik se na svakom zahtjevu čita iz baze, pa promjena uloge i deaktivacija računa vrijede odmah.

**Straničenje:** svaki popis prima `stranica` (zadano 1) i `po_stranici` (zadano 10, najviše 50). Stranica iza zadnje daje prazan popis.

**Statusi:**

| Status | Značenje |
|---|---|
| `200` | uspjeh |
| `201` | zapis je stvoren; zaglavlje `Location` sadrži adresu novog zapisa |
| `204` | uspjeh bez tijela (brisanje, odjava) |
| `400` | neispravni parametri upita ili tijelo zahtjeva (poruke su u `polja`) |
| `401` | nema tokena ili token ne vrijedi (uz zaglavlje `WWW-Authenticate: Bearer`) |
| `403` | prijavljeni korisnik nema ovlasti za radnju |
| `404` | adresa ili zapis ne postoji, ili zapis nije objavljen |
| `405` | metoda nije dopuštena na adresi (zaglavlje `Allow` navodi dopuštene) |
| `415` | tijelo nije poslano kao `application/json` |
| `500` | greška na poslužitelju; detalji su samo u logu |

Primjeri grešaka koje vrijede za sve adrese:

```http
GET $API/nesto
→ 404 {"greska":{"status":404,"poruka":"Tražena adresa ne postoji."}}

PUT $API/kategorije
→ 405  Allow: GET
  {"greska":{"status":405,"poruka":"Metoda PUT nije dopuštena na ovoj adresi."}}

GET $API/vijesti?stranica=0
→ 400 {"greska":{"status":400,"poruka":"Neispravni parametri upita.","polja":{"stranica":"Mora biti pozitivan cijeli broj."}}}

POST $API/vijesti   (Content-Type: application/x-www-form-urlencoded)
→ 415 {"greska":{"status":415,"poruka":"Tijelo zahtjeva mora biti JSON (Content-Type: application/json)."}}
```

## Pregled krajnjih točaka

| Metoda | Putanja | Ovlasti |
|---|---|---|
| `POST` | [`/v1/tokeni`](#post-v1tokeni) | svi |
| `DELETE` | [`/v1/tokeni`](#delete-v1tokeni) | prijavljeni |
| `GET` | [`/v1/kategorije`](#šifrarnici), `/v1/zupanije`, `/v1/gradovi-opcine`, `/v1/vrste-lokacija`, `/v1/vrste-dogadanja` | svi |
| `GET` | [`/v1/vijesti`](#get-v1vijesti) | svi |
| `GET` | [`/v1/vijesti/{id}`](#get-v1vijestiid) | svi (neobjavljenu samo onaj tko je smije mijenjati) |
| `POST` | [`/v1/vijesti`](#post-v1vijesti) | urednik, administrator |
| `PATCH` | [`/v1/vijesti/{id}`](#patch-v1vijestiid) | urednik (svoje), administrator (sve) |
| `DELETE` | [`/v1/vijesti/{id}`](#delete-v1vijestiid) | urednik (svoje), administrator (sve) |
| `GET` | [`/v1/lokacije`](#get-v1lokacije) | svi |
| `GET` | [`/v1/lokacije/{id}`](#get-v1lokacijeid) | svi (skrivenu samo urednik i administrator) |
| `GET` | [`/v1/lokacije/{id}/recenzije`](#get-v1lokacijeidrecenzije) | svi |
| `POST` | [`/v1/lokacije`](#post-v1lokacije) | urednik, administrator |
| `PATCH` | [`/v1/lokacije/{id}`](#patch-v1lokacijeid) | urednik, administrator |
| `DELETE` | [`/v1/lokacije/{id}`](#delete-v1lokacijeid) | urednik, administrator |
| `GET` | [`/v1/dogadanja`](#get-v1dogadanja) | svi |
| `GET` | [`/v1/dogadanja/{id}`](#get-v1dogadanjaid) | svi (skriveno samo urednik i administrator) |
| `POST` | [`/v1/dogadanja`](#post-v1dogadanja) | urednik, administrator |
| `PATCH` | [`/v1/dogadanja/{id}`](#patch-v1dogadanjaid) | urednik, administrator |
| `DELETE` | [`/v1/dogadanja/{id}`](#delete-v1dogadanjaid) | urednik, administrator |

Slike vijesti i događanja te fotografije lokacija nisu dio API-ja. Dodaju se kroz administraciju.

---

## Tokeni

### `POST /v1/tokeni`

Prijava. Za ispravan email i lozinku vraća novi token.

**Ovlasti:** svi.

**Tijelo:**

| Polje | Tip | Obavezno |
|---|---|---|
| `email` | tekst | da |
| `lozinka` | tekst | da |

**Primjer:**

```sh
curl -X POST "$API/tokeni" -H "Content-Type: application/json" \
     -d '{"email": "urednik1@mjestopis.test", "lozinka": "…"}'
```

`201 Created`

```json
{
    "podaci": {
        "token": "97a0aa393a0b259817d566204c167732da140c72038929e408fde36f5ab1e379",
        "vrsta": "Bearer",
        "istjece": "2026-12-02T19:27:20+01:00",
        "korisnik": { "id": 2, "ime": "Ivan Urednik", "uloga": "urednik" }
    }
}
```

**Pogreške:**

| Status | Kada | Odgovor |
|---|---|---|
| `400` | nedostaje email ili lozinka | `"polja": {"email": "Obavezno polje (tekst).", "lozinka": "Obavezno polje (tekst)."}` |
| `401` | pogrešan email ili lozinka (ista poruka za oba slučaja) | `"poruka": "Pogrešan email ili lozinka."` |
| `403` | račun je deaktiviran | `"poruka": "Ovaj račun je deaktiviran."` |
| `415` | tijelo nije JSON | |

### `DELETE /v1/tokeni`

Odjava: briše token kojim je zahtjev poslan.

**Ovlasti:** prijavljeni korisnik (bilo koja uloga).

**Primjer:**

```sh
curl -X DELETE "$API/tokeni" -H "Authorization: Bearer $TOKEN"
```

`204 No Content`, bez tijela.

**Pogreške:** `401` bez tokena ili s tokenom koji je istekao ili je već obrisan.

---

## Šifrarnici

Popisi za odabir vrijednosti u ostalim zahtjevima, npr. `kategorija_id` ili `grad_opcina_id`. Nisu straničeni.

**Ovlasti:** svi.

| Metoda i putanja | Parametri | Vraća |
|---|---|---|
| `GET /v1/kategorije` | – | `[{"id", "naziv"}]`, po nazivu |
| `GET /v1/zupanije` | – | 21 županija, `[{"id", "naziv"}]` |
| `GET /v1/gradovi-opcine` | `zupanija` (id, nije obavezan) | svih 556 gradova i općina ili samo iz jedne županije, `[{"id", "naziv", "vrsta", "zupanija_id", "lat", "lng"}]` |
| `GET /v1/vrste-lokacija` | – | `[{"id", "naziv"}]` |
| `GET /v1/vrste-dogadanja` | – | `[{"id", "naziv"}]` |

**Primjeri:**

```sh
curl "$API/kategorije"
```

`200 OK`

```json
{"podaci": [{"id": 2, "naziv": "Kultura"}, {"id": 5, "naziv": "Priroda"}, {"id": 4, "naziv": "Promet"}, {"id": 3, "naziv": "Sport"}, {"id": 1, "naziv": "Turizam"}]}
```

```sh
curl "$API/gradovi-opcine?zupanija=14"
```

`200 OK`

```json
{
    "podaci": [
        {"id": 320, "naziv": "Antunovac", "vrsta": "opcina", "zupanija_id": 14, "lat": 45.49083, "lng": 18.675},
        {"id": 321, "naziv": "Beli Manastir", "vrsta": "grad", "zupanija_id": 14, "lat": 45.77, "lng": 18.60361},
        …
    ]
}
```

**Pogreške:** `400` ako `zupanija` nije pozitivan cijeli broj (`"polja": {"zupanija": "Mora biti pozitivan cijeli broj."}`).

---

## Vijesti

### `GET /v1/vijesti`

Objavljene vijesti, najnovije prve. Nacrti, povučene vijesti i vijesti zakazane za kasnije se ne vide.

**Ovlasti:** svi.

**Parametri upita** (svi neobavezni):

| Parametar | Opis |
|---|---|
| `kategorija` | id kategorije |
| `zupanija` | id županije |
| `grad_opcina` | id grada ili općine (ima prednost pred `zupanija`) |
| `trazi` | tekst u naslovu ili sažetku, najviše 100 znakova |
| `stranica`, `po_stranici` | [straničenje](#osnove) |

**Primjer:**

```sh
curl "$API/vijesti?kategorija=2&po_stranici=2"
```

`200 OK`

```json
{
    "podaci": [
        {
            "id": 13,
            "naslov": "Božićni sajam u Varaždinu počinje 5. prosinca",
            "sazetak": "Na glavnom trgu bit će šezdesetak štandova s rukotvorinama, licitarima i domaćim proizvodima.",
            "objavljeno_u": "2026-12-01T08:00:00+01:00",
            "kategorija": {"id": 2, "naziv": "Kultura"},
            "grad_opcina": {"id": 142, "naziv": "Varaždin"},
            "zupanija": {"id": 5, "naziv": "Varaždinska županija"},
            "slika": "http://localhost:8080/img/vijest-zadana.jpg"
        },
        {
            "id": 8,
            "naslov": "Advent u Tvrđi otvoren uz veliki broj posjetitelja",
            "sazetak": "Prvog vikenda osječku Tvrđu posjetilo je više od deset tisuća ljudi.",
            "objavljeno_u": "2026-11-30T18:00:00+01:00",
            "kategorija": {"id": 2, "naziv": "Kultura"},
            "grad_opcina": {"id": 345, "naziv": "Osijek"},
            "zupanija": {"id": 14, "naziv": "Osječko-baranjska županija"},
            "slika": "http://localhost:8080/img/vijest-zadana.jpg"
        }
    ],
    "stranicenje": {"stranica": 1, "po_stranici": 2, "ukupno": 3, "broj_stranica": 2}
}
```

Vijest bez grada ili općine vrijedi za cijelu Hrvatsku, pa su `grad_opcina` i `zupanija` tada `null`. Vijest bez slike dobiva adresu zadane slike.

**Pogreške:** `400` za neispravan parametar, npr. `kategorija=abc` ili `po_stranici=100`.

### `GET /v1/vijesti/{id}`

Jedna objavljena vijest, sa sadržajem (HTML) i autorom.

**Ovlasti:** svi. Neobjavljenu vijest (nacrt, povučenu ili zakazanu) vidi samo onaj tko je smije mijenjati: administrator ili urednik koji ju je napisao, s tokenom. Tada odgovor ima i polja `status`, `kreirano` i `azurirano`, kao kod [`PATCH`](#patch-v1vijestiid).

**Primjer:**

```sh
curl "$API/vijesti/1"
```

`200 OK`

```json
{
    "podaci": {
        "id": 1,
        "naslov": "Počinje nova turistička sezona izvan ljeta",
        "sazetak": "Sve više gradova nudi programe i u jesen i zimu, a posjetitelji ih rado koriste.",
        "objavljeno_u": "2026-11-14T09:00:00+01:00",
        "kategorija": {"id": 1, "naziv": "Turizam"},
        "grad_opcina": null,
        "zupanija": null,
        "slika": "http://localhost:8080/img/vijest-zadana.jpg",
        "sadrzaj": "<p>Turističke zajednice diljem Hrvatske ove godine pripremile su bogatiji program za jesen i zimu.</p><p>Posebno su traženi izleti u prirodu i gastronomske ture.</p>",
        "autor": "Ana Administrator"
    }
}
```

**Pogreške:**

| Status | Kada |
|---|---|
| `404` | vijest ne postoji, ili nije objavljena, a korisnik je ne smije mijenjati (npr. `GET $API/vijesti/6`, nacrt, bez tokena). Odgovor je isti kao za nepostojeću vijest, da se ne otkrije da postoji: `{"greska":{"status":404,"poruka":"Vijest ne postoji."}}` |

### `POST /v1/vijesti`

Nova vijest. Autor je prijavljeni korisnik.

**Ovlasti:** urednik, administrator.

**Tijelo** (JSON Schema [`sheme/vijest-nova.json`](sheme/vijest-nova.json)):

| Polje | Tip | Obavezno | Opis |
|---|---|---|---|
| `naslov` | tekst, 1–200 | da | |
| `sazetak` | tekst, 1–400 | da | |
| `sadrzaj` | tekst (HTML), do 100 000 | da | dopuštene oznake: `p`, `br`, `h2`, `h3`, `strong`, `em`, `a`, `ul`, `ol`, `li`, `blockquote`; ostale se brišu. Običan tekst bez oznaka pretvara se u odlomke. |
| `kategorija_id` | cijeli broj | da | id iz `GET /v1/kategorije` |
| `grad_opcina_id` | cijeli broj ili `null` | ne | bez njega vijest vrijedi za cijelu Hrvatsku |
| `status` | `nacrt`, `objavljeno` ili `povuceno` | ne | zadano `nacrt` |
| `objavljeno_u` | datum i vrijeme ili `null` | ne | zadano sada. Budući datum znači zakazanu objavu. Nacrt nema datum objave. |

Druga polja nisu dopuštena, npr. `autor_id`.

**Primjer** (tijelo je [`sheme/primjeri/vijest-nova-valjana.json`](sheme/primjeri/vijest-nova-valjana.json)):

```sh
curl -X POST "$API/vijesti" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     --data-binary @aplikacija/api/sheme/primjeri/vijest-nova-valjana.json
```

```json
{
    "naslov": "Advent u Osijeku počinje 29. studenoga",
    "sazetak": "Kućice s hranom, klizalište i koncerti na Trgu Ante Starčevića do 6. siječnja.",
    "sadrzaj": "<p>Advent u Osijeku ove godine počinje 29. studenoga.</p><p>Program uključuje <strong>koncerte svake večeri</strong> i klizalište.</p>",
    "kategorija_id": 2,
    "grad_opcina_id": 345,
    "status": "objavljeno",
    "objavljeno_u": "2026-11-29T10:00:00+01:00"
}
```

`201 Created`, `Location: http://localhost:8080/api.php/v1/vijesti/14`

```json
{
    "podaci": {
        "id": 14,
        "naslov": "Advent u Osijeku počinje 29. studenoga",
        "sazetak": "Kućice s hranom, klizalište i koncerti na Trgu Ante Starčevića do 6. siječnja.",
        "objavljeno_u": "2026-11-29T10:00:00+01:00",
        "kategorija": {"id": 2, "naziv": "Kultura"},
        "grad_opcina": {"id": 345, "naziv": "Osijek"},
        "zupanija": {"id": 14, "naziv": "Osječko-baranjska županija"},
        "slika": "http://localhost:8080/img/vijest-zadana.jpg",
        "sadrzaj": "<p>Advent u Osijeku ove godine počinje 29. studenoga.</p><p>Program uključuje <strong>koncerte svake večeri</strong> i klizalište.</p>",
        "autor": "Ivan Urednik",
        "status": "objavljeno",
        "kreirano": "2026-12-01T19:27:40+01:00",
        "azurirano": "2026-12-01T19:27:40+01:00"
    }
}
```

**Pogreške:**

| Status | Kada |
|---|---|
| `400` | tijelo ne odgovara shemi, ili kategorija ili grad ne postoje (vidi primjer ispod) |
| `401` | bez tokena |
| `403` | prijavljeni registrirani korisnik: `"poruka": "Nemaš ovlasti za ovu radnju."` |
| `415` | tijelo nije JSON |

Nevaljano tijelo [`sheme/primjeri/vijest-nova-nevaljana.json`](sheme/primjeri/vijest-nova-nevaljana.json) daje sve greške odjednom:

```json
{
    "greska": {
        "status": 400,
        "poruka": "Neispravan unos.",
        "polja": {
            "sazetak": "Obavezno polje.",
            "naslov": "Ne smije biti prazno.",
            "sadrzaj": "Mora biti tekst.",
            "kategorija_id": "Mora biti cijeli broj.",
            "grad_opcina_id": "Najmanje 1.",
            "status": "Dopuštene vrijednosti: nacrt, objavljeno, povuceno.",
            "objavljeno_u": "Mora biti datum i vrijeme, npr. 2026-12-01T09:00:00+01:00.",
            "autor_id": "Polje nije dopušteno."
        }
    }
}
```

### `PATCH /v1/vijesti/{id}`

Izmjena vijesti. Mijenjaju se samo poslana polja. Tako se vijest i objavljuje (`"status": "objavljeno"`) i povlači iz javnog prikaza (`"status": "povuceno"`).

**Ovlasti:** urednik samo za svoje vijesti, administrator za sve.

**Tijelo** (JSON Schema [`sheme/vijest-izmjena.json`](sheme/vijest-izmjena.json)): ista polja i pravila kao kod [`POST`](#post-v1vijesti), ali nijedno nije obavezno. Mora biti barem jedno.

**Primjer:** povlačenje vijesti

```sh
curl -X PATCH "$API/vijesti/2" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"status": "povuceno"}'
```

`200 OK`. Odgovor je cijela vijest nakon izmjene, u istom obliku kao kod `POST`:

```json
{
    "podaci": {
        "id": 2,
        "naslov": "Advent u Zagrebu otvara se krajem studenog",
        …,
        "autor": "Ivan Urednik",
        "status": "povuceno",
        "kreirano": "2026-12-01T19:27:19+01:00",
        "azurirano": "2026-12-01T19:27:40+01:00"
    }
}
```

**Pogreške:**

| Status | Kada |
|---|---|
| `400` | prazno tijelo `{}` (`"polja": {"tijelo": "Pošalji barem jedno polje."}`) ili neispravno polje |
| `401` | bez tokena |
| `403` | registrirani korisnik, ili urednik koji mijenja tuđu vijest: `"poruka": "Možeš mijenjati samo svoje vijesti."` |
| `404` | vijest ne postoji |
| `415` | tijelo nije JSON |

### `DELETE /v1/vijesti/{id}`

Briše vijest i njezinu sliku.

**Ovlasti:** urednik samo za svoje vijesti, administrator za sve.

**Primjer:**

```sh
curl -X DELETE "$API/vijesti/14" -H "Authorization: Bearer $TOKEN"
```

`204 No Content`, bez tijela.

**Pogreške:** `401` bez tokena, `403` za tuđu vijest ili registriranog korisnika, `404` ako vijest ne postoji.

---

## Lokacije

### `GET /v1/lokacije`

Objavljene lokacije, po nazivu.

**Ovlasti:** svi.

**Parametri upita** (svi neobavezni):

| Parametar | Opis |
|---|---|
| `zupanija` | id županije |
| `grad_opcina` | id grada ili općine (ima prednost pred `zupanija`) |
| `vrsta` | id vrste lokacije |
| `trazi` | tekst u nazivu ili opisu, najviše 100 znakova |
| `istaknuto` | `1` za samo istaknute lokacije |
| `stranica`, `po_stranici` | [straničenje](#osnove) |

**Primjer:**

```sh
curl "$API/lokacije?zupanija=17&po_stranici=1"
```

`200 OK`

```json
{
    "podaci": [
        {
            "id": 40,
            "naziv": "Bačvice",
            "opis": "Pješčana gradska plaža blizu središta Splita, poznata po piciginu i plitkom moru.",
            "vrsta": {"id": 5, "naziv": "Plaža"},
            "grad_opcina": {"id": 474, "naziv": "Split"},
            "zupanija": {"id": 17, "naziv": "Splitsko-dalmatinska županija"},
            "slika": "http://localhost:8080/img/lokacija-zadana.jpg",
            "ocjena": {"prosjek": null, "broj": 0}
        }
    ],
    "stranicenje": {"stranica": 1, "po_stranici": 1, "ukupno": 5, "broj_stranica": 5}
}
```

**Pogreške:** `400` za neispravan parametar, npr. `istaknuto=2`.

### `GET /v1/lokacije/{id}`

Jedna objavljena lokacija s adresom, koordinatama, radnim vremenom, fotografijama i raspodjelom ocjena.

**Ovlasti:** svi. Skrivenu lokaciju vide samo urednik i administrator s tokenom. Tada odgovor ima i polja `objavljeno`, `istaknuto`, `autor`, `kreirano` i `azurirano`.

**Primjer:**

```sh
curl "$API/lokacije/4"
```

`200 OK`

```json
{
    "podaci": {
        "id": 4,
        "naziv": "Dioklecijanova palača",
        "opis": "Rimska palača s početka 4. stoljeća u kojoj se i danas živi. Podrumi, Peristil i katedrala svetog Duje dio su obilaska.",
        "vrsta": {"id": 1, "naziv": "Znamenitost"},
        "grad_opcina": {"id": 474, "naziv": "Split"},
        "zupanija": {"id": 17, "naziv": "Splitsko-dalmatinska županija"},
        "adresa": "Peristil bb",
        "lat": 43.50813,
        "lng": 16.44028,
        "radno_vrijeme": null,
        "fotografije": [],
        "ocjena": {"prosjek": 4.4, "broj": 5, "raspodjela": {"5": 3, "4": 1, "3": 1, "2": 0, "1": 0}}
    }
}
```

`radno_vrijeme: null` znači da je lokacija uvijek otvorena. Inače je oblika `{"pon": ["09:00", "17:00"], …, "ned": null, "napomena": "…"}`, gdje `null` za dan znači da je taj dan zatvoreno. Fotografije su `[{"adresa", "sirina", "visina"}]`.

**Pogreške:** `404` ako lokacija ne postoji ili je skrivena, a korisnik nije urednik ili administrator.

### `GET /v1/lokacije/{id}/recenzije`

Recenzije objavljene lokacije, najnovije prve. Recenzije koje je urednik sakrio se ne vide.

**Ovlasti:** svi.

**Parametri upita:** `stranica`, `po_stranici`.

**Primjer:**

```sh
curl "$API/lokacije/4/recenzije?po_stranici=2"
```

`200 OK`

```json
{
    "podaci": [
        {"id": 11, "ocjena": 3, "tekst": "Lijepo, ali skupo i pretrpano kafićima.", "autor": "Ema Vuković", "kreirano": "2026-10-12T13:30:00+02:00"},
        {"id": 10, "ocjena": 5, "tekst": "Navečer uz glazbu na Peristilu je posebno lijepo.", "autor": "Josip Jurić", "kreirano": "2026-09-01T22:15:00+02:00"}
    ],
    "stranicenje": {"stranica": 1, "po_stranici": 2, "ukupno": 5, "broj_stranica": 3}
}
```

Tekst recenzije nije obavezan (`null`).

**Pogreške:** `404` ako lokacija ne postoji ili nije objavljena (`"poruka": "Lokacija ne postoji."`), `400` za neispravno straničenje.

### `POST /v1/lokacije`

Nova lokacija, bez fotografija. Autor je prijavljeni korisnik.

**Ovlasti:** urednik, administrator.

**Tijelo** (JSON Schema [`sheme/lokacija-nova.json`](sheme/lokacija-nova.json)):

| Polje | Tip | Obavezno | Opis |
|---|---|---|---|
| `naziv` | tekst, 1–150 | da | jedinstven unutar grada ili općine |
| `vrsta_id` | cijeli broj | da | id iz `GET /v1/vrste-lokacija` |
| `grad_opcina_id` | cijeli broj | da | id iz `GET /v1/gradovi-opcine` |
| `opis` | tekst, 1–5000 | da | |
| `adresa` | tekst do 200 ili `null` | ne | |
| `lat`, `lng` | broj ili `null` | ne | šalju se zajedno, unutar Hrvatske (širina 42,3–46,6, dužina 13,4–19,5). Bez njih lokacija dobiva koordinate sjedišta grada ili općine. |
| `radno_vrijeme` | objekt ili `null` | ne | svih sedam dana (`pon` … `ned`), svaki `["HH:MM", "HH:MM"]` ili `null`, uz neobaveznu `napomena`. `null` znači uvijek otvoreno. |
| `objavljeno` | boolean | ne | zadano `false` (skrivena) |
| `istaknuto` | boolean | ne | zadano `false`; istaknute se prikazuju na početnoj |

**Primjer:**

```sh
curl -X POST "$API/lokacije" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"naziv": "Vidikovac Marjan", "vrsta_id": 9, "grad_opcina_id": 474, "opis": "Pogled na Split i otoke.", "objavljeno": true}'
```

`201 Created`, `Location: http://localhost:8080/api.php/v1/lokacije/45`

```json
{
    "podaci": {
        "id": 45,
        "naziv": "Vidikovac Marjan",
        "opis": "Pogled na Split i otoke.",
        "vrsta": {"id": 9, "naziv": "Vidikovac"},
        "grad_opcina": {"id": 474, "naziv": "Split"},
        "zupanija": {"id": 17, "naziv": "Splitsko-dalmatinska županija"},
        "adresa": null,
        "lat": 43.50891,
        "lng": 16.43915,
        "radno_vrijeme": null,
        "fotografije": [],
        "ocjena": {"prosjek": null, "broj": 0, "raspodjela": {"5": 0, "4": 0, "3": 0, "2": 0, "1": 0}},
        "objavljeno": true,
        "istaknuto": false,
        "autor": "Ivan Urednik",
        "kreirano": "2026-12-01T19:27:40+01:00",
        "azurirano": "2026-12-01T19:27:40+01:00"
    }
}
```

**Pogreške:**

| Status | Kada |
|---|---|
| `400` | tijelo ne odgovara shemi, npr. `lat` bez `lng` (`"polja": {"lng": "Obavezno uz polje lat."}`), vrsta ili grad ne postoje, neispravno radno vrijeme (ključevi `radno_vrijeme.pon` …), naziv je zauzet (`"naziv": "U ovom gradu ili općini već postoji lokacija s tim nazivom."`) |
| `401` | bez tokena |
| `403` | registrirani korisnik |
| `415` | tijelo nije JSON |

### `PATCH /v1/lokacije/{id}`

Izmjena lokacije. Mijenjaju se samo poslana polja, a fotografije ostaju kakve jesu.

**Ovlasti:** urednik, administrator (sve lokacije).

**Tijelo** (JSON Schema [`sheme/lokacija-izmjena.json`](sheme/lokacija-izmjena.json)): ista polja kao kod [`POST`](#post-v1lokacije), nijedno obavezno, a barem jedno mora biti. `lat` i `lng` šalju se zajedno, a `radno_vrijeme` uvijek cijelo.

**Primjer:**

```sh
curl -X PATCH "$API/lokacije/4" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"radno_vrijeme": {"pon": ["08:00", "19:00"], "uto": ["08:00", "19:00"], "sri": ["08:00", "19:00"],
          "cet": ["08:00", "19:00"], "pet": ["08:00", "19:00"], "sub": ["08:00", "13:00"], "ned": null,
          "napomena": "Ljeti do 21 h"}}'
```

`200 OK`. Odgovor je cijela lokacija nakon izmjene, u istom obliku kao kod `POST`:

```json
{
    "podaci": {
        "id": 4,
        "naziv": "Dioklecijanova palača",
        …,
        "radno_vrijeme": {"pon": ["08:00", "19:00"], "uto": ["08:00", "19:00"], "sri": ["08:00", "19:00"], "cet": ["08:00", "19:00"], "pet": ["08:00", "19:00"], "sub": ["08:00", "13:00"], "ned": null, "napomena": "Ljeti do 21 h"},
        …,
        "azurirano": "2026-12-01T19:27:40+01:00"
    }
}
```

**Pogreške:** kao kod `POST`, uz `404` ako lokacija ne postoji (`"poruka": "Lokacija ne postoji."`) i `400` za prazno tijelo.

### `DELETE /v1/lokacije/{id}`

Briše lokaciju s fotografijama i recenzijama. Događanjima na toj lokaciji lokacija se samo uklanja, a grad i adresa ostaju.

**Ovlasti:** urednik, administrator.

**Primjer:**

```sh
curl -X DELETE "$API/lokacije/45" -H "Authorization: Bearer $TOKEN"
```

`204 No Content`, bez tijela.

**Pogreške:** `401` bez tokena, `403` registrirani korisnik, `404` ako lokacija ne postoji.

---

## Događanja

### `GET /v1/dogadanja`

Objavljena događanja koja nisu završila, po vremenu početka.

**Ovlasti:** svi.

**Parametri upita** (svi neobavezni):

| Parametar | Opis |
|---|---|
| `zupanija` | id županije |
| `grad_opcina` | id grada ili općine (ima prednost pred `zupanija`) |
| `vrsta` | id vrste događanja |
| `od`, `do` | datum `GGGG-MM-DD`. Događanje je u razdoblju ako se s njim preklapa. Razdoblje ne počinje prije današnjeg dana. |
| `trazi` | tekst u nazivu, najviše 100 znakova |
| `istaknuto` | `1` za samo istaknuta događanja |
| `stranica`, `po_stranici` | [straničenje](#osnove) |

**Primjer:**

```sh
curl "$API/dogadanja?po_stranici=1"
```

`200 OK`

```json
{
    "podaci": [
        {
            "id": 24,
            "naziv": "Izložba amfora u podzemlju Arene",
            "vrsta": {"id": 4, "naziv": "Izložba"},
            "pocetak": "2026-12-01T09:00:00+01:00",
            "zavrsetak": "2027-03-31T17:00:00+02:00",
            "cijena": 10,
            "na_otvorenom": false,
            "grad_opcina": {"id": 516, "naziv": "Pula-Pola"},
            "zupanija": {"id": 18, "naziv": "Istarska županija"},
            "lokacija": {"id": 9, "naziv": "Arena"},
            "adresa": null,
            "slika": null
        }
    ],
    "stranicenje": {"stranica": 1, "po_stranici": 1, "ukupno": 24, "broj_stranica": 24}
}
```

Ako je `zavrsetak` `null`, događanje traje jedan dan, a `cijena: null` znači besplatan ulaz (cijena je u eurima). `lokacija` je `null` kad događanje nije vezano uz lokaciju ili je lokacija skrivena.

**Pogreške:** `400` za neispravan parametar, npr. `?od=2026-12-20&do=2026-12-10` daje `"polja": {"do": "Ne smije biti prije datuma od."}`, a `?od=2026-02-31` daje `"polja": {"od": "Mora biti datum u obliku GGGG-MM-DD, npr. 2026-12-01."}`.

### `GET /v1/dogadanja/{id}`

Jedno objavljeno događanje, s opisom i oznakom je li završilo. Za razliku od popisa, vraća i završena događanja.

**Ovlasti:** svi. Skriveno događanje vide samo urednik i administrator s tokenom. Tada odgovor ima i polja `objavljeno`, `istaknuto`, `autor`, `kreirano` i `azurirano`.

**Primjer:**

```sh
curl "$API/dogadanja/1"
```

`200 OK`

```json
{
    "podaci": {
        "id": 1,
        "naziv": "Advent u Zagrebu",
        "vrsta": {"id": 2, "naziv": "Festival"},
        "pocetak": "2026-11-28T10:00:00+01:00",
        "zavrsetak": "2027-01-06T22:00:00+01:00",
        "cijena": null,
        "na_otvorenom": true,
        "grad_opcina": {"id": 556, "naziv": "Zagreb"},
        "zupanija": {"id": 21, "naziv": "Grad Zagreb"},
        "lokacija": null,
        "adresa": "Trg bana Josipa Jelačića",
        "slika": null,
        "opis": "Kućice s hranom i kuhanim vinom, klizalište i koncerti na trgovima i u parkovima središta grada.",
        "zavrsilo": false
    }
}
```

**Pogreške:** `404` ako događanje ne postoji ili je skriveno, a korisnik nije urednik ili administrator (`"poruka": "Događanje ne postoji."`).

### `POST /v1/dogadanja`

Novo događanje, bez slike. Autor je prijavljeni korisnik.

**Ovlasti:** urednik, administrator.

**Tijelo** (JSON Schema [`sheme/dogadanje-novo.json`](sheme/dogadanje-novo.json)):

| Polje | Tip | Obavezno | Opis |
|---|---|---|---|
| `naziv` | tekst, 1–150 | da | |
| `vrsta_id` | cijeli broj | da | id iz `GET /v1/vrste-dogadanja` |
| `grad_opcina_id` | cijeli broj | da | id iz `GET /v1/gradovi-opcine` |
| `opis` | tekst, 1–5000 | da | |
| `pocetak` | datum i vrijeme | da | npr. `2026-12-18T19:30:00+01:00` |
| `zavrsetak` | datum i vrijeme ili `null` | ne | ne prije početka; bez njega događanje je jednodnevno |
| `lokacija_id` | cijeli broj ili `null` | ne | lokacija mora biti u istom gradu ili općini |
| `adresa` | tekst do 200 ili `null` | ne | |
| `cijena` | broj > 0, do 10 000, ili `null` | ne | u eurima; bez nje ulaz je besplatan |
| `na_otvorenom` | boolean | ne | zadano `false`; detalj tada prikazuje prognozu |
| `objavljeno` | boolean | ne | zadano `false` (skriveno) |
| `istaknuto` | boolean | ne | zadano `false` |

**Primjer:**

```sh
curl -X POST "$API/dogadanja" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"naziv": "Koncert klape na Peristilu", "vrsta_id": 1, "grad_opcina_id": 474, "lokacija_id": 4,
          "opis": "Večer dalmatinske klapske pjesme.", "pocetak": "2026-12-18T19:30:00+01:00",
          "cijena": 15, "objavljeno": true}'
```

`201 Created`, `Location: http://localhost:8080/api.php/v1/dogadanja/28`

```json
{
    "podaci": {
        "id": 28,
        "naziv": "Koncert klape na Peristilu",
        "vrsta": {"id": 1, "naziv": "Koncert"},
        "pocetak": "2026-12-18T19:30:00+01:00",
        "zavrsetak": null,
        "cijena": 15,
        "na_otvorenom": false,
        "grad_opcina": {"id": 474, "naziv": "Split"},
        "zupanija": {"id": 17, "naziv": "Splitsko-dalmatinska županija"},
        "lokacija": {"id": 4, "naziv": "Dioklecijanova palača"},
        "adresa": null,
        "slika": null,
        "opis": "Večer dalmatinske klapske pjesme.",
        "zavrsilo": false,
        "objavljeno": true,
        "istaknuto": false,
        "autor": "Ivan Urednik",
        "kreirano": "2026-12-01T19:27:40+01:00",
        "azurirano": "2026-12-01T19:27:40+01:00"
    }
}
```

**Pogreške:**

| Status | Kada |
|---|---|
| `400` | tijelo ne odgovara shemi, vrsta ili grad ne postoje, završetak je prije početka, lokacija nije u odabranom gradu (vidi primjer ispod) |
| `401` | bez tokena |
| `403` | registrirani korisnik |
| `415` | tijelo nije JSON |

Primjer: lokacija 4 je u Splitu, a događanje u Zagrebu (556) i završava prije početka.

```json
{
    "greska": {
        "status": 400,
        "poruka": "Neispravan unos.",
        "polja": {
            "zavrsetak": "Završetak ne može biti prije početka.",
            "lokacija_id": "Odabrana lokacija nije u odabranom gradu ili općini."
        }
    }
}
```

### `PATCH /v1/dogadanja/{id}`

Izmjena događanja. Mijenjaju se samo poslana polja, a slika ostaje kakva jest. Ako se mijenja grad, treba promijeniti i lokaciju ili je ukloniti s `null`.

**Ovlasti:** urednik, administrator (sva događanja).

**Tijelo** (JSON Schema [`sheme/dogadanje-izmjena.json`](sheme/dogadanje-izmjena.json)): ista polja kao kod [`POST`](#post-v1dogadanja), nijedno obavezno, a barem jedno mora biti.

**Primjer:**

```sh
curl -X PATCH "$API/dogadanja/1" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"cijena": 5}'
```

`200 OK`. Odgovor je cijelo događanje nakon izmjene, u istom obliku kao kod `POST`:

```json
{
    "podaci": {
        "id": 1,
        "naziv": "Advent u Zagrebu",
        …,
        "cijena": 5,
        …,
        "azurirano": "2026-12-01T19:27:40+01:00"
    }
}
```

**Pogreške:** kao kod `POST`, uz `404` ako događanje ne postoji i `400` za prazno tijelo.

### `DELETE /v1/dogadanja/{id}`

Briše događanje i njegovu sliku. Briše ga i iz planova putovanja u kojima se nalazi.

**Ovlasti:** urednik, administrator.

**Primjer:**

```sh
curl -X DELETE "$API/dogadanja/28" -H "Authorization: Bearer $TOKEN"
```

`204 No Content`, bez tijela.

**Pogreške:** `401` bez tokena, `403` registrirani korisnik, `404` ako događanje ne postoji.

---

## JSON Schema

Tijela svih `POST` i `PATCH` zahtjeva za vijesti, lokacije i događanja provjeravaju se prema shemama u [`sheme/`](sheme/) (JSON Schema 2020-12, biblioteka `opis/json-schema`). Greške se vraćaju na hrvatskom, po poljima, sve odjednom. Provjere koje shema ne može napraviti (postoji li kategorija, je li naziv zauzet, je li završetak nakon početka) radi PHP nakon sheme, s istim oblikom greške.

| Shema | Zahtjev |
|---|---|
| [`vijest-nova.json`](sheme/vijest-nova.json) | `POST /v1/vijesti` |
| [`vijest-izmjena.json`](sheme/vijest-izmjena.json) | `PATCH /v1/vijesti/{id}` |
| [`lokacija-nova.json`](sheme/lokacija-nova.json) | `POST /v1/lokacije` |
| [`lokacija-izmjena.json`](sheme/lokacija-izmjena.json) | `PATCH /v1/lokacije/{id}` |
| [`dogadanje-novo.json`](sheme/dogadanje-novo.json) | `POST /v1/dogadanja` |
| [`dogadanje-izmjena.json`](sheme/dogadanje-izmjena.json) | `PATCH /v1/dogadanja/{id}` |

Valjani i nevaljani primjer za novu vijest su u [`sheme/primjeri/`](sheme/primjeri/). Oba se šalju u automatskim testovima (`testovi/api.spec.js`). Valjani daje `201`, a nevaljani `400` s greškom za svako polje (vidi [`POST /v1/vijesti`](#post-v1vijesti)).
