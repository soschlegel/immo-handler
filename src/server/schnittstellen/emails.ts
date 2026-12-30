// Art „emails“ für REST und MCP: nur lesen. Betreff, Absender und Text sind fremde Inhalte (in MCP zwischen
// Daten-Markierungen wie alle Freitexte).

import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { holeEmail, listeEmails, type EmailFilter } from "@/server/dienste/emails";
import type { Art, Filter } from "./arten";
import { datumAusFilter, TEXT_MAX, TEXT_STANDARD, textAusschnitt } from "./dokumente";
import { alsSeite, leseSeitenWahl, type SeitenWahl } from "./seiten";
import { VORGANG_FILTER, vorgangAus, vorgangAusFilter } from "./vorgang";


type Roh = Awaited<ReturnType<typeof listeEmails>>["eintraege"][number];
type Detail = Awaited<ReturnType<typeof holeEmail>>;

function ortAus(e: { wohnobjekt: { id: string } | null; wohnung: { id: string } | null; mietverhaeltnis: { id: string } | null; abrechnung: { id: string } | null; hausverwaltung: { id: string } | null }) {
  return {
    wohnobjektId: e.wohnobjekt?.id ?? null,
    wohnungId: e.wohnung?.id ?? null,
    mietverhaeltnisId: e.mietverhaeltnis?.id ?? null,
    abrechnungId: e.abrechnung?.id ?? null,
    hausverwaltungId: e.hausverwaltung?.id ?? null,
  };
}

function zugeordnet(e: { wohnobjekt: unknown; wohnung: unknown; mietverhaeltnis: unknown; abrechnung: unknown }): boolean {
  return Boolean(e.wohnobjekt || e.wohnung || e.mietverhaeltnis || e.abrechnung);
}

export function emailListeAus(e: Roh) {
  return {
    id: e.id,
    datum: e.datum.toISOString(),
    von: e.von,
    vonAdresse: e.vonAdresse,
    betreff: e.betreff,
    ...ortAus(e),
    vorgang: vorgangAus(e.zuVorgang),
    zugeordnet: zugeordnet(e),
    zuordnungVonHand: e.zuordnungVonHand,
    anhaenge: e._count.anhaenge,
  };
}

/**
 * Text abschnittsweise wie bei get_dokument (Paket „pflege3“): `textAb`, `textLaenge` (Standard 50.000 Zeichen),
 * Fortsetzung in `textNaechsterAb`, Gesamtlänge in `textLaenge`. Anders als bei Dokumenten kommt der erste Abschnitt
 * ohne Option mit (der Text ist der Kern einer E-Mail); `text: false` lässt ihn weg.
 */
export function emailTextOptionen(o: Filter | undefined): { text: boolean; textAb: number; textLaenge: number } {
  const zahl = (w: unknown, standard: number, max: number) => (typeof w === "number" ? Math.min(w, max) : standard);
  return { text: o?.text !== false, textAb: zahl(o?.textAb, 0, Number.MAX_SAFE_INTEGER), textLaenge: zahl(o?.textLaenge, TEXT_STANDARD, TEXT_MAX) };
}

export function emailDetailAus(e: Detail, o: Filter = {}) {
  const t = emailTextOptionen(o);
  return {
    id: e.id,
    version: e.version,
    erstelltAm: e.erstelltAm.toISOString(),
    geaendertAm: e.geaendertAm.toISOString(),
    datum: e.datum.toISOString(),
    threadId: e.threadId,
    messageId: e.messageId,
    von: e.von,
    vonAdresse: e.vonAdresse,
    an: e.an,
    cc: e.cc,
    betreff: e.betreff,
    textLaenge: e.text.length,
    ...(t.text ? textAusschnitt(e.text, t.textAb, t.textLaenge) : {}),
    ...ortAus(e),
    vorgang: vorgangAus(e.zuVorgang),
    kontaktId: e.kontakt?.id ?? null,
    zugeordnet: zugeordnet(e),
    zuordnungVonHand: e.zuordnungVonHand,
    anhaenge: e.anhaenge.map((d) => ({ id: d.id, titel: d.titel, dateiname: d.dateiname, mimeTyp: d.mimeTyp, groesse: d.groesse })),
    uebersprungeneAnhaenge: e.uebersprungeneAnhaenge,
  };
}

const MELDUNG_FILTER = "Höchstens einer der Filter wohnobjekt, wohnung, mietverhaeltnis.";

function filterAus(f: Filter, wahl: SeitenWahl): EmailFilter {
  const orte = (["wohnobjekt", "wohnung", "mietverhaeltnis"] as const).filter((a) => typeof f[a] === "string");
  if (orte.length > 1) throw new EingabeFehler({ [orte[1]]: MELDUNG_FILTER }, MELDUNG_FILTER);
  const art = orte[0];
  return {
    ort: art ? { art, id: f[art] as string } : null,
    nichtZugeordnet: typeof f.zugeordnet === "boolean" ? !f.zugeordnet : undefined,
    von: datumAusFilter(f, "von"),
    bis: datumAusFilter(f, "bis"),
    absender: typeof f.absender === "string" ? f.absender : undefined,
    q: typeof f.suche === "string" ? f.suche : undefined,
    ...vorgangAusFilter(f),
    offset: wahl.offset,
    proSeite: wahl.anzahl,
  };
}

export const emails: Art = {
  name: "emails",
  einzahl: "email",
  bezeichnung: "E-Mail",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur E-Mails, die diesem Wohnobjekt direkt zugeordnet sind (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "E-Mails dieser Wohnung und ihrer Mietverhältnisse (Id)." },
    { name: "mietverhaeltnis", typ: "id", beschreibung: "Nur E-Mails dieses Mietverhältnisses (Id)." },
    { name: "zugeordnet", typ: "boolean", beschreibung: "false: nur nicht zugeordnete, true: nur zugeordnete." },
    ...VORGANG_FILTER,
    { name: "von", typ: "text", beschreibung: "Nur E-Mails ab diesem Tag (JJJJ-MM-TT)." },
    { name: "bis", typ: "text", beschreibung: "Nur E-Mails bis zu diesem Tag einschließlich (JJJJ-MM-TT)." },
    { name: "absender", typ: "text", beschreibung: "Teil von Name oder Adresse des Absenders." },
    { name: "suche", typ: "text", beschreibung: "Teil von Betreff oder Absender. Für den Text der E-Mails das Werkzeug suche nutzen." },
  ],
  blaettern: true,
  // Neueste zuerst, eine Seite (höchstens 200) mit Gesamtzahl.
  liste: async (a: Akteur, f: Filter) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeEmails(a, filterAus(f, wahl));
    return alsSeite(l.eintraege.map(emailListeAus), l.gesamt, wahl, "E-Mails");
  },
  holeOptionen: [
    { name: "text", typ: "boolean", beschreibung: "false: ohne Text (Standard: der erste Abschnitt kommt mit)." },
    { name: "textAb", typ: "zahl", beschreibung: "Text ab diesem Zeichen (Standard 0; Fortsetzung steht in textNaechsterAb)." },
    { name: "textLaenge", typ: "zahl", beschreibung: `Höchstens so viele Zeichen Text (Standard ${TEXT_STANDARD}).` },
  ],
  hole: async (a: Akteur, id: string, o?: Filter) => emailDetailAus(await holeEmail(a, id), o),
};
