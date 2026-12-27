// Legt die Grunddaten des Browser-Durchlaufs in die Vorlage-Datenbank (Aufruf nur aus e2e/lauf.mjs, über tsx): Objekt mit
// zwei Eigentümern je zur Hälfte, Einheit, Mietverhältnis mit ausgeglichenem Mietkonto, freigegebener Mietvertrag, Zugang
// des Mieters und ein selbst genutztes Haus – derselbe Stand, den die Gruppe „anlegen“ über die Oberfläche herstellt –,
// dazu ein leer stehendes Nachbarhaus, damit Listen nicht nur einen Eintrag haben.
// Alles läuft über die Dienste mit dem Test-Admin als Akteur (wie src/server/beispieldaten), keine eigene Fachlogik.
// Schreibt die Adressen als JSON in die Datei aus dem ersten Argument.

import { writeFileSync } from "node:fs";
import { datumZuEingabe, heute } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { holeTestAdmin } from "@/server/anmeldung/test-anmeldung";
import { richteTestMieterEin } from "@/server/anmeldung/test-mieter";
import { beispieldatenErlaubt } from "@/server/beispieldaten/schranke";
import { db } from "@/server/db";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { holeEigentumAmOrt, setzeEigentumsanteile } from "@/server/dienste/eigentum";
import { legeEigentuemerAn } from "@/server/dienste/eigentuemer";
import { erfasseMietzahlung } from "@/server/dienste/mietkonto-schreiben";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeHausAn, legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import * as g from "./grundlage";

async function legeGrunddatenAn(): Promise<g.GrundlagenPfade> {
  if (!beispieldatenErlaubt(process.env.NODE_ENV, process.env.DATABASE_URL)) throw new Error("Grunddaten nur in eine Entwicklungs-Datenbank (Name auf _dev) und nicht mit NODE_ENV=production.");
  const u = await db.$transaction((tx) => holeTestAdmin(tx));
  const a: Akteur = { art: "sitzung", nutzer: { id: u.id, email: u.email, name: u.name, rolle: "ADMIN", eingeschraenkt: false } };

  const objekt = await legeWohnobjektAn(a, { name: g.objektName, strasse: "Durchlaufweg 7", plz: "10115", ort: "Berlin", weg: "ja" });
  const anteile = [];
  for (const name of g.eigentuemerNamen) anteile.push({ eigentuemerId: (await legeEigentuemerAn(a, { name, anschrift: "Eigenweg 1, 10115 Berlin" })).id, anteil: "50" });
  await setzeEigentumsanteile(a, { wohnobjektId: objekt.id }, (await holeEigentumAmOrt(a, { wohnobjektId: objekt.id })).stand, anteile);

  const wohnung = await legeWohnungAn(a, objekt.id, { bezeichnung: g.wohnungName, lage: "1. OG rechts", wohnflaecheQm: "62,5" });
  const h = heute();
  const monatsErster = datumZuEingabe(new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), 1)));
  const mv = await legeMietverhaeltnisAn(a, wohnung.id, {
    beginn: "2025-03-01",
    kaltmiete: "820",
    nebenkostenVorauszahlung: "160",
    kontoAb: monatsErster,
    mieter: [{ name: g.mieterName, email: g.mieterEmail }],
  });
  await erfasseMietzahlung(a, mv.id, { datum: monatsErster, betrag: "980" });
  await legeDokumentAn(a, { titel: g.dokumentTitel, kategorie: "MIETVERTRAG", mietverhaeltnisId: mv.id, fuerMieter: true }, { name: "mietvertrag.txt", inhalt: g.dokumentInhalt });
  await richteTestMieterEin({ email: g.mieterEmail, passwort: g.mieterPasswort });

  await legeHausAn(a, { name: g.hausName, strasse: "Försterweg 2", plz: "21465", ort: "Reinbek", grundstuecksflaecheQm: "720", selbstGenutztAb: "2025-01-01" });

  // Sechs weitere Einheiten: Erst ab acht Einträgen hat die Ortsauswahl eine Suche (src/lib/orts-optionen.ts).
  const nachbar = await legeWohnobjektAn(a, { name: g.nachbarName, strasse: "Durchlaufweg 9", plz: "10115", ort: "Berlin", weg: "nein" });
  for (let n = 1; n <= 6; n++) await legeWohnungAn(a, nachbar.id, { bezeichnung: `Nachbar ${n}`, wohnflaecheQm: "50" });
  return { wohnungPfad: `/wohnungen/${wohnung.id}`, mietverhaeltnisPfad: `/mietverhaeltnisse/${mv.id}` };
}

try {
  writeFileSync(process.argv[2], JSON.stringify(await legeGrunddatenAn()));
} catch (fehler) {
  console.error(fehler);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
