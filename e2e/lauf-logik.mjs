// Reine Funktionen zu e2e/lauf.mjs (Browser-Durchlauf): Gruppen, Namen der Datenbanken, Aufruf, Auswahl einzelner
// Schritte. Ohne Datenbank und Prozesse, damit e2e/lauf-logik.test.ts sie prüfen kann.

/** Endung der Testdateien; jede Datei e2e/<gruppe>.spec.ts ist eine Gruppe. */
const ENDUNG = ".spec.ts";
const GRUPPE = /^[a-z][a-z0-9-]*$/;
/** Längster Datenbankname, den Postgres nicht still kürzt. */
const HOECHSTLAENGE = 63;

/** Gruppen aus den Dateinamen von e2e/, alphabetisch. Die einzige Liste der Gruppen: Auch der Workflow fragt sie hier ab. */
export function gruppenAus(dateien) {
  const gruppen = dateien.filter((d) => d.endsWith(ENDUNG)).map((d) => d.slice(0, -ENDUNG.length)).sort();
  const falsch = gruppen.find((g) => !GRUPPE.test(g) || g === "vorlage");
  if (falsch) throw new Error(`e2e/${falsch}${ENDUNG}: Der Name einer Gruppe besteht aus Kleinbuchstaben, Ziffern und Bindestrichen („vorlage“ ist vergeben).`);
  return gruppen;
}

/** Diese Gruppe prüft, was zwischen den Browsern abweicht, und läuft in allen drei; WebKit ist der Kern von Safari. */
const ALLE_BROWSER = "browser";

/** Browser einer Gruppe (Namen wie in Playwright). Danach richten sich playwright.config.ts und der Workflow (`--browser <gruppe>`). */
export function browserFuer(gruppe) {
  return gruppe === ALLE_BROWSER ? ["chromium", "firefox", "webkit"] : ["chromium"];
}

/** Name der Datenbank aus DATABASE_URL; nur auf _dev (Schranke der Test-Anmeldung), nie eine Datenbank des Durchlaufs selbst. */
export function stammAus(databaseUrl) {
  let name = null;
  try {
    name = decodeURIComponent(new URL(databaseUrl ?? "").pathname.slice(1));
  } catch {
    // unten mit derselben Meldung abgelehnt
  }
  if (!name || !/^[a-z0-9_]+_dev$/i.test(name) || /_lauf_[a-z0-9_]+_dev$/i.test(name)) {
    throw new Error(`Der Browser-Durchlauf braucht eine Datenbank mit Namen auf _dev (DATABASE_URL zeigt auf ${name || "nichts"}).`);
  }
  return name.slice(0, -"_dev".length);
}

/** Datenbank einer Gruppe: immo_dev → immo_lauf_<gruppe>_dev. Endet auf _dev, sonst gäbe es keine Test-Anmeldung. */
export function datenbankFuer(stamm, gruppe) {
  const name = `${stamm}_lauf_${gruppe.replaceAll("-", "_")}_dev`;
  if (name.length > HOECHSTLAENGE) throw new Error(`Der Datenbankname ${name} ist länger als ${HOECHSTLAENGE} Zeichen.`);
  return name;
}

/** true, wenn `name` eine Datenbank des Durchlaufs genau dieses Stamms ist (nur solche werden gelöscht). */
export function gehoertZumLauf(stamm, name) {
  return name.startsWith(`${stamm}_lauf_`) && /^[a-z0-9_]+_dev$/.test(name.slice(`${stamm}_lauf_`.length));
}

/**
 * Aufruf lesen: Gruppen in der gewünschten Reihenfolge (ohne Angabe alle), `--schritt <Teil des Titels>` (mehrfach),
 * `--liste`; alles nach `--` geht an Playwright.
 */
export function leseAufruf(argumente, alleGruppen) {
  const ergebnis = { gruppen: [], schritte: [], liste: false, weiter: [] };
  const trenner = argumente.indexOf("--");
  const eigene = trenner < 0 ? argumente : argumente.slice(0, trenner);
  if (trenner >= 0) ergebnis.weiter = argumente.slice(trenner + 1);
  for (let i = 0; i < eigene.length; i++) {
    const a = eigene[i];
    if (a === "--liste") ergebnis.liste = true;
    else if (a === "--schritt") {
      const text = eigene[++i];
      if (!text) throw new Error("Nach --schritt fehlt ein Teil des Titels.");
      ergebnis.schritte.push(text);
    } else if (alleGruppen.includes(a)) ergebnis.gruppen.push(a);
    else throw new Error(`Unbekannt: ${a}. Gruppen: ${alleGruppen.join(", ")}. Weitere Angaben: --schritt "<Teil des Titels>", --liste; Angaben für Playwright nach „--“.`);
  }
  ergebnis.gruppen = [...new Set(ergebnis.gruppen)];
  if (!ergebnis.gruppen.length) ergebnis.gruppen = [...alleGruppen];
  return ergebnis;
}

/**
 * Sucht Schritte im JSON-Bericht von `playwright test --list` und liefert je Datei die Zeilen, die laufen müssen. Schritte
 * in einem describe bauen aufeinander auf („Kette“): Zu einem gesuchten Schritt gehören alle davor im selben describe.
 */
export function waehleSchritte(bericht, texte) {
  const auswahl = new Map();
  const gefunden = new Set();
  const passt = (titel) => {
    const treffer = texte.filter((t) => titel.toLowerCase().includes(t.toLowerCase()));
    treffer.forEach((t) => gefunden.add(t));
    return treffer.length > 0;
  };
  const besuche = (suite, datei, tiefe) => {
    const treffer = suite.specs.map((s) => passt(s.title));
    const bis = treffer.lastIndexOf(true);
    suite.specs.forEach((s, i) => {
      if (tiefe > 0 ? i > bis : !treffer[i]) return;
      auswahl.set(datei, [...(auswahl.get(datei) ?? []), s.line]);
    });
    for (const kind of suite.suites ?? []) besuche(kind, datei, tiefe + 1);
  };
  for (const datei of bericht.suites ?? []) besuche(datei, datei.file.slice(0, -ENDUNG.length), 0);
  const fehlt = texte.filter((t) => !gefunden.has(t));
  if (fehlt.length) throw new Error(`Kein Schritt enthält: ${fehlt.map((t) => `„${t}“`).join(", ")}.`);
  return auswahl;
}

/**
 * Vorgabe für gleichzeitige Gruppen: je Gruppe zweieinhalb Kerne und 3 GB freier Speicher (gemessen: Server, Browser und Übersetzung).
 * Mit sieben Gruppen auf 16 Kernen (je zwei Kerne) lief eine Datenbank-Transaktion des Servers ins Zeitlimit von 5 s; sechs waren stabil.
 */
export function gleichzeitig(wunsch, { kerne, freieGb, gruppen }) {
  if (wunsch !== undefined && wunsch !== "") {
    const n = Number(wunsch);
    if (!Number.isInteger(n) || n < 1) throw new Error("DURCHLAUF_PARALLEL braucht eine ganze Zahl ab 1.");
    return Math.min(n, gruppen);
  }
  return Math.max(1, Math.min(gruppen, Math.floor(kerne / 2.5), Math.floor(freieGb / 3)));
}

/** Warnung der Bibliothek pg (Issue #4): Auf einer Verbindung lief schon eine Abfrage; ab pg 9 ist das ein Fehler. */
const GLEICHZEITIG = "Calling client.query() when the client is already executing a query";

/**
 * Meldung, wenn der Mitschnitt eines Servers die Warnung enthält, sonst null. Node gibt sie je Prozess nur einmal aus; mit
 * `--trace-deprecation` stehen die Aufrufe darunter.
 */
export function gleichzeitigeAbfrage(mitschnitt) {
  const zeilen = mitschnitt.split(/\r?\n/);
  const i = zeilen.findIndex((z) => z.includes(GLEICHZEITIG));
  if (i < 0) return null;
  const weg = zeilen.slice(i + 1, i + 13).filter((z) => /^\s+at /.test(z));
  return ["In einer Transaktion liefen Abfragen gleichzeitig über eine Verbindung (pg 9 lehnt das ab).", ...weg].join("\n");
}
