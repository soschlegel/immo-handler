// Stammdaten-Arten für REST und MCP (Paket „pflege3“: aus arten.ts gelöst, dort steht die Registry): Hausverwaltungen,
// Wohnobjekte, Wohnungen, Mietverhältnisse, Selbstnutzungen und Kontakte. Nur Eingabe und Ausgabe; die Fachlogik
// liegt in den Diensten.

import { hatGewerke } from "@/lib/kontakte/gewerk";
import { leseStatusFilter } from "@/lib/objekt-status";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  aendereHausverwaltung,
  holeHausverwaltung,
  legeHausverwaltungAn,
  listeHausverwaltungen,
} from "@/server/dienste/hausverwaltungen";
import { holeBankverbindungAmOrt } from "@/server/dienste/bankverbindung";
import { holeEigentumAmOrt } from "@/server/dienste/eigentum";
import { aendereKontakt, holeKontakt, legeKontaktAn, listeKontakte } from "@/server/dienste/kontakte";
import {
  aendereMietverhaeltnis,
  holeMietverhaeltnis,
  legeMietverhaeltnisAn,
  listeMietverhaeltnisse,
} from "@/server/dienste/mietverhaeltnisse";
import { aendereWohnobjekt, holeWohnobjekt, legeWohnobjektAn, listeWohnobjekte } from "@/server/dienste/wohnobjekte";
import { aendereWohnung, holeWohnung, legeWohnungAn, listeWohnungen } from "@/server/dienste/wohnungen";
import {
  aendereSelbstnutzung,
  holeSelbstnutzung,
  legeSelbstnutzungAn,
  listeSelbstnutzungen,
} from "@/server/dienste/selbstnutzungen";
import {
  hausverwaltungAus,
  hausverwaltungDetailAus,
  kontaktAus,
  mietverhaeltnisAus,
  selbstnutzungAus,
  wohnobjektAus,
  wohnobjektDetailAus,
  wohnungAus,
  wohnungDetailAus,
} from "./ausgabe";
import { pruefenAusAbfrage, pruefeMieterhoehungAussen } from "./mieterhoehung";
import {
  ergaenze,
  HAUSVERWALTUNG_FELDER,
  KONTAKT_ANLEGEN_FELDER,
  KONTAKT_FELDER,
  MIETVERHAELTNIS_AENDERN_FELDER,
  MIETVERHAELTNIS_ANLEGEN_FELDER,
  MIETVERHAELTNIS_FELDER,
  pruefeEingabe,
  SELBSTNUTZUNG_ANLEGEN_FELDER,
  SELBSTNUTZUNG_FELDER,
  WOHNOBJEKT_FELDER,
  WOHNUNG_ANLEGEN_FELDER,
  WOHNUNG_AENDERN_FELDER,
  zuDienstEingabe,
} from "./eingabe";
import type { Art, Filter } from "./arten";
import { mitAussenNamen, verlangeBaseVersion } from "./gemeinsam";
import { seiteAusDienst, seiteAusListe } from "./seiten";
import { mietkontenKurz } from "@/server/dienste/mietkonto";
import { erfasseAnfahrtAussen } from "./anfahrt";
import { erfasseMietzahlungAussen } from "./mietkonto";
import { jsonAntwort } from "./json-antwort";
import { leseJsonRumpf } from "./json-rumpf";
import { ladeVertragsakte } from "@/server/dienste/vertragsakte";
import { mietvertragAus } from "./vertragsdokumente";
import { kuendigungsfristAussen } from "./kuendigung";

/**
 * Wirksame Eigentümer mit Anteil (Paket „eigentuemer“) für get_wohnobjekt und get_wohnung; `herkunft`: eigene der
 * Einheit, vom Wohnobjekt oder keine (dann gilt der Betreiber der Installation).
 */
async function eigentumAus(a: Akteur, ort: { wohnobjektId: string } | { wohnungId: string }) {
  const e = await holeEigentumAmOrt(a, ort);
  return { herkunft: e.herkunft, anteile: e.wirksam.map((x) => ({ eigentuemerId: x.eigentuemerId, name: x.name, anteilProzent: x.basispunkte / 100 })) };
}

/**
 * Abweichende Bankverbindung des Orts (Paket „schreiben2“) für get_wohnobjekt und get_wohnung: nur lesen, mit derselben Sicht wie
 * die IBAN am Eigentümer; `gilt` nennt, woher Schreiben ihr Konto nehmen (einheit, objekt, vermieter, null = keins).
 */
async function bankAus(a: Akteur, ort: { wohnobjektId: string } | { wohnungId: string }) {
  const b = await holeBankverbindungAmOrt(a, ort);
  return { hinterlegt: b.hinterlegt, iban: b.eigene?.iban ?? null, kontoinhaber: b.eigene?.kontoinhaber ?? null, bank: b.eigene?.bank ?? null, gilt: b.quelle };
}

export const hausverwaltungen: Art = {
  name: "hausverwaltungen",
  einzahl: "hausverwaltung",
  bezeichnung: "Hausverwaltung",
  filter: [],
  anlegenFelder: HAUSVERWALTUNG_FELDER,
  aendernFelder: HAUSVERWALTUNG_FELDER,
  blaettern: true,
  liste: (a, f) => seiteAusDienst(f, "Hausverwaltungen", (b) => listeHausverwaltungen(a, b), (h) => hausverwaltungAus(h)),
  hole: async (a, id) => hausverwaltungDetailAus(await holeHausverwaltung(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(HAUSVERWALTUNG_FELDER, eingabe);
    return hausverwaltungAus(await mitAussenNamen(() => legeHausverwaltungAn(a, zuDienstEingabe(daten))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(HAUSVERWALTUNG_FELDER, eingabe);
    const gespeichert = hausverwaltungAus(await holeHausverwaltung(a, id));
    const alles = ergaenze(HAUSVERWALTUNG_FELDER, gespeichert, daten);
    return hausverwaltungAus(
      await mitAussenNamen(() => aendereHausverwaltung(a, id, baseVersion, zuDienstEingabe(alles))),
    );
  },
};

export const wohnobjekte: Art = {
  name: "wohnobjekte",
  einzahl: "wohnobjekt",
  bezeichnung: "Wohnobjekt",
  filter: [{ name: "status", typ: "text", beschreibung: "bestand (Vorgabe), kandidaten, verworfen oder alle." }],
  anlegenFelder: WOHNOBJEKT_FELDER,
  aendernFelder: WOHNOBJEKT_FELDER,
  blaettern: true,
  liste: async (a, f) => seiteAusListe(f, "Wohnobjekten", await listeWohnobjekte(a, leseStatusFilter(f.status)), (w) => wohnobjektAus(w)),
  hole: async (a, id) => ({ ...wohnobjektDetailAus(await holeWohnobjekt(a, id)), eigentuemer: await eigentumAus(a, { wohnobjektId: id }), bankverbindung: await bankAus(a, { wohnobjektId: id }) }),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(WOHNOBJEKT_FELDER, eingabe);
    return wohnobjektAus(await mitAussenNamen(() => legeWohnobjektAn(a, zuDienstEingabe(daten))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(WOHNOBJEKT_FELDER, eingabe);
    const gespeichert = wohnobjektAus(await holeWohnobjekt(a, id));
    const alles = ergaenze(WOHNOBJEKT_FELDER, gespeichert, daten);
    return wohnobjektAus(await mitAussenNamen(() => aendereWohnobjekt(a, id, baseVersion, zuDienstEingabe(alles))));
  },
};

export const wohnungen: Art = {
  name: "wohnungen",
  einzahl: "wohnung",
  bezeichnung: "Wohnung (Einheit: Wohnung, Haus oder Stellplatz)",
  filter: [{ name: "wohnobjekt", typ: "id", beschreibung: "Nur Wohnungen dieses Wohnobjekts (Id)." }],
  anlegenFelder: WOHNUNG_ANLEGEN_FELDER,
  aendernFelder: WOHNUNG_AENDERN_FELDER,
  blaettern: true,
  liste: (a, f) =>
    seiteAusDienst(f, "Wohnungen", (b) => listeWohnungen(a, { wohnobjektId: f.wohnobjekt as string | undefined }, b), (w) => wohnungAus(w)),
  hole: async (a, id) => ({ ...wohnungDetailAus(await holeWohnung(a, id)), eigentuemer: await eigentumAus(a, { wohnungId: id }), bankverbindung: await bankAus(a, { wohnungId: id }) }),
  unterpfade: {
    // POST /api/v1/wohnungen/{id}/anfahrt (Paket „steuer2“, wie das MCP-Werkzeug erfasse_anfahrt)
    anfahrt: {
      POST: async (a, id, request) => jsonAntwort(await erfasseAnfahrtAussen(a, id, () => leseJsonRumpf(request, 16 * 1024)), 201),
    },
  },
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnobjektId, ...daten } = pruefeEingabe(WOHNUNG_ANLEGEN_FELDER, eingabe);
    return wohnungAus(await mitAussenNamen(() => legeWohnungAn(a, wohnobjektId as string, zuDienstEingabe(daten))));
  },
  // Der Dienst ändert ohnehin nur übergebene Felder.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(WOHNUNG_AENDERN_FELDER, eingabe);
    return wohnungAus(await mitAussenNamen(() => aendereWohnung(a, id, baseVersion, zuDienstEingabe(daten))));
  },
};

/** Mieter aus der Ausgabe mit Id: Der Dienst aktualisiert vorhandene Mieter anhand der Id. */
function mieterMitId(m: unknown) {
  return Array.isArray(m) ? m.map(({ id, name, email, telefon, anrede, anredeNachname, anredeFrei, geburtsdatum, bisherigeAnschrift }) => ({ id, name, email, telefon, anrede, anredeNachname, anredeFrei, geburtsdatum, bisherigeAnschrift })) : m;
}

/** Mietverhältnis mit Mietstufen und Kurzfassung des Kontos (Paket „mietkonto“). */
async function mvMitKonto(a: Akteur, id: string) {
  const mv = await holeMietverhaeltnis(a, id);
  return mietverhaeltnisAus(mv, undefined, (await mietkontenKurz(a, [id])).get(id) ?? null);
}

export const mietverhaeltnisse: Art = {
  name: "mietverhaeltnisse",
  einzahl: "mietverhaeltnis",
  bezeichnung: "Mietverhältnis",
  filter: [
    { name: "wohnung", typ: "id", beschreibung: "Nur Mietverhältnisse dieser Wohnung (Id)." },
    { name: "aktuell", typ: "boolean", beschreibung: "true: nur aktuelle, false: nur frühere und künftige." },
  ],
  anlegenFelder: MIETVERHAELTNIS_ANLEGEN_FELDER,
  aendernFelder: MIETVERHAELTNIS_AENDERN_FELDER,
  blaettern: true,
  // Paket „mietkonto“: mit Mietstufen und Kurzfassung des Kontos (je Seite gesammelt geladen).
  liste: async (a, f) => {
    const seite = await seiteAusDienst(
      f,
      "Mietverhältnissen",
      (b) => listeMietverhaeltnisse(a, { wohnungId: f.wohnung as string | undefined, aktuell: f.aktuell as boolean | undefined }, b),
      (m) => m,
    );
    const konten = await mietkontenKurz(a, seite.eintraege.map((m) => m.id));
    return { ...seite, eintraege: seite.eintraege.map((m) => mietverhaeltnisAus(m, undefined, konten.get(m.id) ?? null)) };
  },
  // Paket „vertrag“: Zustand der Mietverträge, unterschriebene Exemplare, Nachträge, geltender Vertrag
  hole: async (a, id) => ({ ...(await mvMitKonto(a, id)), mietvertrag: mietvertragAus(await ladeVertragsakte(a, id)) }),
  hinweisSchreiben:
    "kaltmieteCent und nebenkostenVorauszahlungCent ändern die heute gültige Mietstufe (Korrektur); eine Mieterhöhung ab einem Datum ist create_mietstufe. Zahlungen: erfasse_mietzahlung. Ein altes Mietverhältnis nachtragen: kontoAb (z. B. der Erste des laufenden Monats) und optional kontoAnfangssaldoCent setzen, sonst zählen alle Monate seit Beginn als offen.",
  unterpfade: {
    // Paket „mieterhoehung“: rechnet nur (wie das MCP-Werkzeug pruefe_mieterhoehung)
    "mieterhoehung-pruefen": {
      GET: async (a, id, request) => jsonAntwort(await pruefeMieterhoehungAussen(a, id, pruefenAusAbfrage(new URL(request.url).searchParams))),
    },
    // POST /api/v1/mietverhaeltnisse/{id}/mietzahlung: Mietzahlung in einer Eingabe (wie das MCP-Werkzeug).
    mietzahlung: {
      POST: async (a, id, request) => jsonAntwort(await erfasseMietzahlungAussen(a, id, () => leseJsonRumpf(request, 16 * 1024)), 201),
    },
    // GET /api/v1/mietverhaeltnisse/{id}/kuendigungsfrist?von=…&zugangAm=… (Paket „kuendigung“): rechnet nur, speichert nichts.
    kuendigungsfrist: {
      GET: async (a, id, request) => jsonAntwort(await kuendigungsfristAussen(a, id, Object.fromEntries(new URL(request.url).searchParams))),
    },
  },
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnungId, ...daten } = pruefeEingabe(MIETVERHAELTNIS_ANLEGEN_FELDER, eingabe);
    const mv = await mitAussenNamen(() => legeMietverhaeltnisAn(a, wohnungId as string, zuDienstEingabe(daten)));
    return mvMitKonto(a, mv.id);
  },
  // Fehlende Felder kommen aus dem gespeicherten Stand; Mieter mit Id bleiben erhalten, ohne Id kommen neu dazu.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(MIETVERHAELTNIS_AENDERN_FELDER, eingabe);
    const gespeichert = mietverhaeltnisAus(await holeMietverhaeltnis(a, id));
    const alles = ergaenze(MIETVERHAELTNIS_FELDER, { ...gespeichert, mieter: mieterMitId(gespeichert.mieter) }, daten);
    await mitAussenNamen(() => aendereMietverhaeltnis(a, id, baseVersion, zuDienstEingabe(alles)));
    return mvMitKonto(a, id);
  },
};

export const selbstnutzungen: Art = {
  name: "selbstnutzungen",
  einzahl: "selbstnutzung",
  bezeichnung: "Selbstnutzung",
  filter: [{ name: "wohnung", typ: "id", beschreibung: "Nur Selbstnutzungen dieser Einheit (Id)." }],
  anlegenFelder: SELBSTNUTZUNG_ANLEGEN_FELDER,
  aendernFelder: SELBSTNUTZUNG_FELDER,
  blaettern: true,
  liste: (a, f) =>
    seiteAusDienst(f, "Selbstnutzungen", (b) => listeSelbstnutzungen(a, { wohnungId: f.wohnung as string | undefined }, b), (s) => selbstnutzungAus(s)),
  hole: async (a, id) => selbstnutzungAus(await holeSelbstnutzung(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnungId, ...daten } = pruefeEingabe(SELBSTNUTZUNG_ANLEGEN_FELDER, eingabe);
    return selbstnutzungAus(await mitAussenNamen(() => legeSelbstnutzungAn(a, wohnungId as string, zuDienstEingabe(daten))));
  },
  // Fehlende Felder kommen aus dem gespeicherten Stand; die Einheit ist fest.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(SELBSTNUTZUNG_FELDER, eingabe);
    const gespeichert = selbstnutzungAus(await holeSelbstnutzung(a, id));
    const alles = ergaenze(SELBSTNUTZUNG_FELDER, gespeichert, daten);
    return selbstnutzungAus(await mitAussenNamen(() => aendereSelbstnutzung(a, id, baseVersion, zuDienstEingabe(alles))));
  },
  hinweisSchreiben: "Zeitraum darf sich nicht mit Mietverhältnissen oder anderen Selbstnutzungen der Einheit überschneiden. Löschen nur in der Web-Oberfläche.",
};

const MELDUNG_KONTAKT_FILTER = "Bitte genau einen Filter angeben: wohnobjekt, mietverhaeltnis oder allgemein=true. Über alles sucht das Adressbuch.";

/** Kontakte listet diese Art je Ort: genau einer der drei Filter ist nötig (über alles: Art „adressbuch“). */
function kontaktOrtAusFilter(f: Filter) {
  const wohnobjekt = f.wohnobjekt as string | undefined;
  const mietverhaeltnis = f.mietverhaeltnis as string | undefined;
  const allgemein = f.allgemein === true;
  if ([wohnobjekt, mietverhaeltnis, allgemein].filter(Boolean).length === 1) {
    if (wohnobjekt) return { art: "wohnobjekt", id: wohnobjekt } as const;
    if (mietverhaeltnis) return { art: "mietverhaeltnis", id: mietverhaeltnis } as const;
    return { art: "allgemein" } as const;
  }
  throw new EingabeFehler({ wohnobjekt: MELDUNG_KONTAKT_FILTER }, MELDUNG_KONTAKT_FILTER);
}

export const kontakte: Art = {
  name: "kontakte",
  einzahl: "kontakt",
  bezeichnung: "Kontakt",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Kontakte dieses Wohnobjekts (Id). Genau ein Filter ist nötig." },
    { name: "mietverhaeltnis", typ: "id", beschreibung: "Kontakte dieses Mietverhältnisses (Id). Genau ein Filter ist nötig." },
    { name: "allgemein", typ: "boolean", beschreibung: "true: allgemeine Kontakte (für alle Objekte wählbar). Genau ein Filter ist nötig." },
  ],
  hinweisSchreiben:
    "Allgemeine Kontakte (für alle Objekte; Feld allgemein, nur lesbar), die Zuordnung zu weiteren Objekten, die Freigabe für Mieter und Löschen gibt es nur in der Web-Oberfläche. Vor dem Anlegen mit liste_adressbuch prüfen, ob es den Kontakt schon gibt.",
  anlegenFelder: KONTAKT_ANLEGEN_FELDER,
  aendernFelder: KONTAKT_FELDER,
  blaettern: true,
  liste: async (a, f) => seiteAusListe(f, "Kontakten", await listeKontakte(a, kontaktOrtAusFilter(f)), (k) => kontaktAus(k)),
  hole: async (a, id) => kontaktAus(await holeKontakt(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(KONTAKT_ANLEGEN_FELDER, eingabe);
    return kontaktAus(await mitAussenNamen(() => legeKontaktAn(a, zuDienstEingabe(daten))));
  },
  // Der Dienst ersetzt alle Felder; fehlende kommen aus dem gespeicherten Stand. Zuordnungen bleiben.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(KONTAKT_FELDER, eingabe);
    const gespeichert = kontaktAus(await holeKontakt(a, id));
    // Wechselt die Rolle weg vom Handwerker, entfallen gespeicherte Gewerke (nur ausdrücklich genannte wären ein Fehler).
    const ohneGewerk = daten.rolle && !hatGewerke(String(daten.rolle)) ? { gewerke: [], bevorzugt: false } : {};
    const alles = ergaenze(KONTAKT_FELDER, { ...gespeichert, ...ohneGewerk }, daten);
    return kontaktAus(await mitAussenNamen(() => aendereKontakt(a, id, baseVersion, zuDienstEingabe(alles))));
  },
};
