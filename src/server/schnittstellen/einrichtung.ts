// Art „einrichtung“ für REST und MCP (Paket „einstieg“): nur lesen – die offenen Punkte der Liste „Was noch fehlt“
// für die Person, der der Key gehört (ein Assistent fragt „was fehlt noch?“ und pflegt gezielt nach). Ein Eintrag je
// Fund. Die Liste blättert über die gerechnete Liste (Funde werden beim Lesen gerechnet, nicht gespeichert; so zählt
// `gesamt` genau, was die Sicht zulässt) – Muster wie bei den Erinnerungen. Ausblenden gibt es nur in der Web-Oberfläche;
// ausgeblendete Prüfungen fehlen, außer mit `ausgeblendete=true`.

import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { holeEinrichtung } from "@/server/dienste/einrichtung";
import type { PruefungsStand } from "@/lib/einrichtung/auswertung";
import type { Fund } from "@/lib/einrichtung/typen";
import type { Art, Filter } from "./arten";
import { seiteAusListe } from "./seiten";

const WICHTIGKEITEN = ["noetig", "empfohlen", "moeglich"] as const;

function ausgabe({ f, p }: { f: Fund; p: PruefungsStand }) {
  return {
    id: f.schluessel,
    pruefung: p.id,
    bereich: p.bereich,
    wichtigkeit: p.wichtigkeit,
    aussage: p.titel,
    nutzen: p.nutzen,
    eintrag: { art: f.eintrag.art, id: f.eintrag.id, titel: f.eintrag.titel, zusatz: f.eintrag.zusatz ?? null, wohnobjektId: f.eintrag.wohnobjektId },
    ziel: f.eintrag.href,
    ausgeblendet: p.ausgeblendet,
  };
}

async function alleFunde(a: Akteur, f: Filter) {
  if (f.wichtigkeit !== undefined && !WICHTIGKEITEN.includes(f.wichtigkeit as (typeof WICHTIGKEITEN)[number])) {
    throw new EingabeFehler({ wichtigkeit: "Bitte noetig, empfohlen oder moeglich angeben." });
  }
  if (f.ausgeblendete !== undefined && typeof f.ausgeblendete !== "boolean") throw new EingabeFehler({ ausgeblendete: "Bitte true oder false angeben." });
  const e = await holeEinrichtung(a);
  const pruefungen = [...e.bereiche.flatMap((b) => b.pruefungen), ...(f.ausgeblendete === true ? e.ausgeblendet : [])];
  return {
    einrichtung: e,
    funde: pruefungen
      .filter((p) => (f.pruefung === undefined || p.id === f.pruefung) && (f.wichtigkeit === undefined || p.wichtigkeit === f.wichtigkeit))
      .flatMap((p) => p.funde.map((x) => ({ f: x, p }))),
  };
}

export const einrichtung: Art = {
  name: "einrichtung",
  einzahl: "einrichtungspunkt",
  bezeichnung:
    "Offener Punkt der Liste „Was noch fehlt“ (Seite Einrichten): fehlende Angaben wie Wohnfläche, Kaution, Personenzahl, Abschreibung, Rücklage, Zählerstände – je Fund mit Prüfung, Wichtigkeit (noetig, empfohlen, moeglich), Nutzen, betroffenem Eintrag und Ziel in der Web-Oberfläche",
  filter: [
    { name: "pruefung", typ: "text", beschreibung: "Nur diese Prüfung, z. B. wohnflaeche, kaution, personen, abschreibung, ruecklage." },
    { name: "wichtigkeit", typ: "text", beschreibung: "noetig, empfohlen oder moeglich." },
    { name: "ausgeblendete", typ: "boolean", beschreibung: "true = auch Prüfungen, die die Person ausgeblendet hat." },
  ],
  blaettern: true,
  liste: async (a, f) => {
    const { einrichtung: e, funde } = await alleFunde(a, f);
    return { ...seiteAusListe(f, "offene Punkte", funde, ausgabe), fortschritt: e.fortschritt };
  },
  hole: async (a, id) => {
    const { funde } = await alleFunde(a, { ausgeblendete: true });
    const treffer = funde.find((x) => x.f.schluessel === id);
    if (!treffer) throw new NichtGefundenFehler("Diesen offenen Punkt gibt es nicht (mehr).");
    return ausgabe(treffer);
  },
};
