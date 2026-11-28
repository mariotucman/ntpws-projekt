// Popis vijesti preko API-ja (api.php/v1/vijesti), bez ponovnog učitavanja stranice.
// Bez JavaScripta ili ako API ne radi, stranica se učitava na običan način.
(() => {
  const predlozak = document.getElementById("predlozak-vijesti");
  const forma = document.querySelector("form.filtar");

  if (!predlozak || !forma) {
    return;
  }

  const api = predlozak.dataset.api;
  const poStranici = predlozak.dataset.poStranici;
  const roditelj = predlozak.parentNode;
  const radnje = forma.querySelector(".filtar__radnje");
  const POLJA = ["trazi", "zupanija", "grad_opcina", "kategorija"];

  // Gumb „Poništi filtar” prikazuje se samo uz filtar. Ako ga PHP nije ispisao, stvara se ovdje.
  let ponisti = radnje.querySelector("a");
  if (!ponisti) {
    ponisti = document.createElement("a");
    ponisti.className = "gumb gumb--obrub";
    ponisti.href = "index.php?stranica=vijesti";
    ponisti.textContent = "Poništi filtar";
  }

  let zadnjiZahtjev = null;

  // Filtar iz adrese stranice, npr. index.php?stranica=vijesti&kategorija=2&str=3
  const filtarIzAdrese = (adresa) => {
    const parametri = new URL(adresa, location.href).searchParams;
    const filtar = { str: Math.max(1, Number.parseInt(parametri.get("str"), 10) || 1) };

    for (const polje of POLJA) {
      filtar[polje] = (parametri.get(polje) ?? "").trim();
    }

    return filtar;
  };

  const filtarIzObrasca = () => {
    const podaci = new FormData(forma);
    const filtar = { str: 1 };

    for (const polje of POLJA) {
      filtar[polje] = String(podaci.get(polje) ?? "").trim();
    }

    return filtar;
  };

  const jeFiltrirano = (filtar) => POLJA.some((polje) => filtar[polje] !== "");

  // Parametri bez praznih polja filtra
  const parametriFiltra = (filtar, osnovni) => {
    const parametri = new URLSearchParams(osnovni);

    for (const polje of POLJA) {
      if (filtar[polje] !== "") {
        parametri.set(polje, filtar[polje]);
      }
    }

    return parametri;
  };

  // Adresa stranice za filtar, ista kao u PHP-u (prva stranica nema str)
  const adresaStranice = (filtar) => {
    const parametri = parametriFiltra(filtar, { stranica: "vijesti" });

    if (filtar.str > 1) {
      parametri.set("str", filtar.str);
    }

    return `index.php?${parametri}`;
  };

  const adresaApija = (filtar) =>
    `${api}?${parametriFiltra(filtar, { stranica: filtar.str, po_stranici: poStranici })}`;

  // Polja obrasca prema filtru (kod gumba Natrag i Poništi filtar).
  // Događaj change osvježava popis gradova u filtar-podrucja.js.
  const postaviObrazac = (filtar) => {
    const { trazi, zupanija, grad_opcina: grad, kategorija } = forma.elements;

    trazi.value = filtar.trazi;
    zupanija.value = filtar.zupanija;
    zupanija.dispatchEvent(new Event("change"));
    grad.value = filtar.grad_opcina;
    grad.dispatchEvent(new Event("change"));
    kategorija.value = filtar.kategorija;
  };

  // Datum iz API-ja (2026-11-13T10:30:00+01:00) kao na stranici: 13. 11. 2026.
  const datum = (iso) => {
    const [godina, mjesec, dan] = iso.slice(0, 10).split("-");
    return `${Number(dan)}. ${Number(mjesec)}. ${godina}.`;
  };

  const kartica = (vijest) => {
    const element = predlozak.content.firstElementChild.cloneNode(true);
    const poveznica = element.querySelector(".vijest-kartica__naslov a");
    const vrijeme = element.querySelector("time");

    element.querySelector(".vijest-kartica__slika").src = vijest.slika;
    element.querySelector(".oznaka--kategorija").textContent = vijest.kategorija.naziv;
    poveznica.href = `index.php?stranica=vijest&id=${vijest.id}`;
    poveznica.textContent = vijest.naslov;
    element.querySelector(".vijest-kartica__mjesto").textContent = vijest.grad_opcina
      ? `${vijest.grad_opcina.naziv}, ${vijest.zupanija.naziv}`
      : "Cijela Hrvatska";
    vrijeme.dateTime = vijest.objavljeno_u.slice(0, 10);
    vrijeme.textContent = datum(vijest.objavljeno_u);
    element.querySelector(".vijest-kartica__sazetak").textContent = vijest.sazetak;

    return element;
  };

  // Straničenje kao predlosci/dijelovi/stranicenje.php
  const stranicenje = (filtar, brojStranica) => {
    const nav = document.createElement("nav");
    nav.className = "stranicenje";

    const dodajPoveznicu = (broj, tekst, rel = "") => {
      const poveznica = document.createElement("a");
      poveznica.className = "stranicenje__poveznica";
      poveznica.href = adresaStranice({ ...filtar, str: broj });
      poveznica.textContent = tekst;
      if (rel !== "") {
        poveznica.rel = rel;
      }
      nav.append(poveznica);
    };

    if (filtar.str > 1) {
      dodajPoveznicu(filtar.str - 1, "Prethodna", "prev");
    }

    for (let broj = 1; broj <= brojStranica; broj++) {
      if (broj === filtar.str) {
        const trenutna = document.createElement("span");
        trenutna.className = "stranicenje__poveznica stranicenje__poveznica--trenutna";
        trenutna.textContent = broj;
        nav.append(trenutna);
      } else {
        dodajPoveznicu(broj, broj);
      }
    }

    if (filtar.str < brojStranica) {
      dodajPoveznicu(filtar.str + 1, "Sljedeća", "next");
    }

    return nav;
  };

  // Zamjenjuje kartice, straničenje i praznu poruku novima, na istom mjestu (ispred predloška)
  const prikazi = (filtar, vijesti, brojStranica) => {
    for (const stari of roditelj.querySelectorAll(
      ":scope > .vijest-kartica, :scope > .stranicenje, :scope > .poruka--prazno",
    )) {
      stari.remove();
    }

    const novi = document.createDocumentFragment();

    if (vijesti.length === 0) {
      const poruka = document.createElement("p");
      poruka.className = "poruka poruka--prazno";
      poruka.textContent = jeFiltrirano(filtar)
        ? "Nema objavljenih vijesti za odabrani filtar."
        : "Trenutno nema objavljenih vijesti.";
      novi.append(poruka);
    } else {
      novi.append(...vijesti.map(kartica));
      if (brojStranica > 1) {
        novi.append(stranicenje(filtar, brojStranica));
      }
    }

    roditelj.insertBefore(novi, predlozak);

    if (jeFiltrirano(filtar)) {
      radnje.append(ponisti);
    } else {
      ponisti.remove();
    }
  };

  // Dohvaća vijesti za filtar i prikazuje ih.
  // novaAdresa: adresa stranice se dodaje u povijest preglednika (ne kod gumba Natrag).
  const ucitaj = async (filtar, { novaAdresa = true, pomakni = false } = {}) => {
    // Odgovor na prijašnji zahtjev koji još nije stigao više nije potreban
    zadnjiZahtjev?.abort();
    const kontroler = new AbortController();
    zadnjiZahtjev = kontroler;

    try {
      const odgovor = await fetch(adresaApija(filtar), {
        headers: { Accept: "application/json" },
        signal: kontroler.signal,
      });

      if (!odgovor.ok) {
        throw new Error(`API je vratio status ${odgovor.status}`);
      }

      const { podaci, stranicenje: podaciStranicenja } = await odgovor.json();

      // Stranica iza zadnje prikazuje zadnju stranicu, kao u PHP-u
      if (podaci.length === 0 && filtar.str > podaciStranicenja.broj_stranica) {
        await ucitaj({ ...filtar, str: podaciStranicenja.broj_stranica }, { novaAdresa, pomakni });
        return;
      }

      prikazi(filtar, podaci, podaciStranicenja.broj_stranica);

      if (novaAdresa) {
        history.pushState(filtar, "", adresaStranice(filtar));
      }
      if (pomakni) {
        forma.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (greska) {
      if (greska.name === "AbortError") {
        return;
      }
      // API ne radi: stranica se učitava na običan način, preko PHP-a
      location.assign(adresaStranice(filtar));
    }
  };

  // Klik koji otvara novu karticu ili prozor (Ctrl, Shift, srednja tipka) ostaje pregledniku
  const obicanKlik = (dogadaj) =>
    dogadaj.button === 0 && !dogadaj.ctrlKey && !dogadaj.metaKey && !dogadaj.shiftKey && !dogadaj.altKey;

  forma.addEventListener("submit", (dogadaj) => {
    dogadaj.preventDefault();
    ucitaj(filtarIzObrasca());
  });

  ponisti.addEventListener("click", (dogadaj) => {
    if (!obicanKlik(dogadaj)) {
      return;
    }
    dogadaj.preventDefault();
    const filtar = filtarIzAdrese(ponisti.href);
    postaviObrazac(filtar);
    ucitaj(filtar);
  });

  roditelj.addEventListener("click", (dogadaj) => {
    const poveznica = dogadaj.target.closest(".stranicenje a");

    if (!poveznica || !roditelj.contains(poveznica) || !obicanKlik(dogadaj)) {
      return;
    }
    dogadaj.preventDefault();
    ucitaj(filtarIzAdrese(poveznica.href), { pomakni: true });
  });

  // Gumbi Natrag i Naprijed u pregledniku
  window.addEventListener("popstate", (dogadaj) => {
    const filtar = dogadaj.state ?? filtarIzAdrese(location.href);
    postaviObrazac(filtar);
    ucitaj(filtar, { novaAdresa: false });
  });

  // Početno stanje, da se gumbom Natrag može vratiti na stranicu kakva je učitana
  history.replaceState(filtarIzAdrese(location.href), "", location.href);
})();
