// Art „auswertungen“ für REST und MCP (Paket „auswertungen“, nur lesen): dieselben Zahlen wie die Seite „Auswertungen“, ohne Grafik und PDF.
// Die Liste nennt die Themen, der Einzelabruf mit dem Thema als Id (get_auswertung, GET /api/v1/auswertungen/ueberschuss) liefert die
// Daten zu Zeitraum, Ort und Eigentümer. Fehlt etwas für eine Kennzahl, ist `wert` null und `fehlt` nennt es; gilt sie nur für einen Teil der
// Einheiten, sagt `umfang`, für wie viele und welche fehlen. Aus dem Steuer-Report kommen
// nur Summen je Jahr und Ort; der Report selbst bleibt der Web-Oberfläche vorbehalten.

import { GROESSTE_POSTEN } from "@/lib/auswertungen/ausgaben";
import { HINWEIS_KEINE_BERATUNG, stelleDar } from "@/lib/auswertungen/darstellung";
import type { Auswertung, AuswertungsDaten } from "@/lib/auswertungen/typen";
import { istThema, MAX_JAHRE, THEMA_TITEL, THEMEN, type AuswertungsOrt } from "@/lib/auswertungen/wahl";
import { datumZuEingabe, heute } from "@/lib/datum";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import { ladeAuswertung } from "@/server/dienste/auswertungen";
import type { Art, Filter } from "./arten";
import { alsSeite, leseSeitenWahl } from "./seiten";

const OPTIONEN = [
  { name: "von", typ: "text", beschreibung: `Erstes Jahr, z. B. 2022 (Vorgabe: dasselbe wie bis). Höchstens ${MAX_JAHRE} Jahre.` },
  { name: "bis", typ: "text", beschreibung: "Letztes Jahr, z. B. 2025 (Vorgabe: das laufende Jahr; später geht nicht)." },
  { name: "wohnobjekt", typ: "id", beschreibung: "Nur dieses Wohnobjekt mit allen Einheiten (Id). Ohne wohnobjekt/wohnung: der ganze Bestand." },
  { name: "wohnung", typ: "id", beschreibung: "Nur diese Einheit (Id)." },
  { name: "eigentuemer", typ: "id", beschreibung: "Alle Beträge mit dem Anteil dieses Eigentümers (Id)." },
] as const satisfies Art["filter"];

function wahlAus(f: Filter) {
  const fehler: Record<string, string> = {};
  const laufend = heute().getUTCFullYear();
  const jahr = (name: "von" | "bis", vorgabe: number) => {
    const w = f[name];
    if (w === undefined) return vorgabe;
    if (typeof w === "string" && /^\d{4}$/.test(w) && Number(w) >= 1900 && Number(w) <= laufend) return Number(w);
    fehler[name] = `Bitte ein Jahr bis ${laufend} angeben, z. B. ${laufend - 1}.`;
    return vorgabe;
  };
  const bis = jahr("bis", laufend);
  const von = jahr("von", bis);
  if (!fehler.von && !fehler.bis && von > bis) fehler.von = "von liegt nach bis.";
  if (!fehler.von && !fehler.bis && bis - von + 1 > MAX_JAHRE) fehler.von = `Höchstens ${MAX_JAHRE} Jahre je Abruf; bitte in Abschnitten abrufen.`;
  if (f.wohnobjekt && f.wohnung) fehler.wohnung = "Höchstens einer der Filter wohnobjekt, wohnung.";
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  const ort: AuswertungsOrt | null = f.wohnung ? { art: "wohnung", id: String(f.wohnung) } : f.wohnobjekt ? { art: "wohnobjekt", id: String(f.wohnobjekt) } : null;
  return { von, bis, ort, eigentuemerId: f.eigentuemer ? String(f.eigentuemer) : null };
}

const tag = (d: Date | null) => (d ? datumZuEingabe(d) : null);
const prozent = (tausendstel: number | null) => (tausendstel === null ? null : tausendstel / 1000);

function datenAus(d: AuswertungsDaten) {
  if (d.thema === "ueberschuss") return { ...d, monate: d.monate?.map((m) => ({ ...m, monat: m.monat + 1 })) ?? null };
  if (d.thema === "ausgaben") {
    return { ...d, groesste: d.groesste.map((p) => ({ ...p, datum: tag(p.datum) })), groessteHinweis: `Höchstens die ${GROESSTE_POSTEN} größten Ausgaben; alle Buchungen liefert die Art buchungen.` };
  }
  if (d.thema === "steuer") return d;
  return {
    ...d,
    jahre: d.jahre.map((j) => ({ ...j, stichtag: tag(j.stichtag) })),
    darlehen: d.darlehen.map(({ zinssatzTausendstel, ...x }) => ({ ...x, zinssatzProzent: prozent(zinssatzTausendstel), zinsbindungBis: tag(x.zinsbindungBis) })),
  };
}

export function auswertungAus(a: Auswertung) {
  const d = stelleDar(a);
  const { ort } = a.wahl;
  return {
    id: a.wahl.thema,
    titel: d.titel,
    von: a.wahl.von,
    bis: a.wahl.bis,
    /** das letzte Jahr läuft noch */
    laufendesJahr: a.laufendesJahr,
    stand: tag(a.stand),
    bereich: { titel: a.bereichTitel, wohnobjektId: ort?.art === "wohnobjekt" ? ort.id : null, wohnungId: ort?.art === "wohnung" ? ort.id : null },
    eigentuemer: a.eigentuemer,
    sicht: d.sicht,
    erklaerungen: d.erklaerungen,
    hinweise: [HINWEIS_KEINE_BERATUNG, ...a.hinweise],
    ...datenAus(a.daten),
  };
}

export const auswertungen: Art = {
  name: "auswertungen",
  einzahl: "auswertung",
  bezeichnung: "Auswertung (Kennzahlen aus Buchungen, Steuer-Report und Darlehen)",
  filter: [],
  blaettern: true,
  liste: async (a, f) => {
    verlangeLesen(a);
    const seite = leseSeitenWahl(f);
    const themen = THEMEN.map((id) => ({ id, titel: THEMA_TITEL[id] }));
    return alsSeite(themen.slice(seite.offset, seite.offset + seite.anzahl), themen.length, seite, "Auswertungen");
  },
  holeBeschreibung: `id ist das Thema: ${THEMEN.join(", ")}.`,
  holeOptionen: [...OPTIONEN],
  hole: async (a, id, o = {}) => {
    verlangeLesen(a);
    if (!istThema(id)) throw new NichtGefundenFehler(`Diese Auswertung gibt es nicht. Themen: ${THEMEN.join(", ")}.`);
    return auswertungAus(await ladeAuswertung(a, { thema: id, ...wahlAus(o) }));
  },
};
