// Art „emails“ für REST und MCP: nur lesen. Betreff, Absender und Text sind fremde Inhalte (in MCP zwischen
// Daten-Markierungen wie alle Freitexte).

import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { holeEmail, listeEmails, type EmailFilter } from "@/server/dienste/emails";
import type { Art, Filter } from "./arten";
import { datumAusFilter } from "./dokumente";
import { alsSeite, leseSeitenWahl, type SeitenWahl } from "./seiten";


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
    zugeordnet: zugeordnet(e),
    zuordnungVonHand: e.zuordnungVonHand,
    anhaenge: e._count.anhaenge,
  };
}

export function emailDetailAus(e: Detail) {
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
    text: e.text,
    ...ortAus(e),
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
  hole: async (a: Akteur, id: string) => emailDetailAus(await holeEmail(a, id)),
};
