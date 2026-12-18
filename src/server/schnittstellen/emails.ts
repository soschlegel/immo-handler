// Art „emails“ für REST und MCP: nur lesen. Betreff, Absender und Text sind fremde Inhalte (in MCP zwischen
// Daten-Markierungen wie alle Freitexte).

import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { holeEmail, listeEmails, type EmailFilter } from "@/server/dienste/emails";
import type { Art, Filter } from "./arten";

/** Höchstzahl je Liste (neueste zuerst). */
export const MAX_LISTE = 200;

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

function filterAus(f: Filter): EmailFilter {
  const orte = (["wohnobjekt", "wohnung", "mietverhaeltnis"] as const).filter((a) => typeof f[a] === "string");
  if (orte.length > 1) throw new EingabeFehler({ [orte[1]]: MELDUNG_FILTER }, MELDUNG_FILTER);
  const art = orte[0];
  return {
    ort: art ? { art, id: f[art] as string } : null,
    nichtZugeordnet: typeof f.zugeordnet === "boolean" ? !f.zugeordnet : undefined,
    proSeite: MAX_LISTE,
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
  ],
  liste: async (a: Akteur, f: Filter) => (await listeEmails(a, filterAus(f))).eintraege.map(emailListeAus),
  hole: async (a: Akteur, id: string) => emailDetailAus(await holeEmail(a, id)),
};
