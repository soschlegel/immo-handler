// Angaben einer Aufgabe für die Tabelle im Browser (`AufgabenTabelle`): nur, was die Zeile zeigt. Die Verweise, die nur der Dialog „Aufgabe
// bearbeiten“ vorbelegt, gehen nur mit Schreibrecht mit, der Satz zur Rückfrage nur, wenn gelöscht werden darf.

import { postBleibtText, postText } from "@/components/vorgang/felder";
import type { AufgabenPrioritaet, AufgabenStatus } from "@/lib/aufgaben";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";

export interface AufgabeZeile {
  id: string;
  version: number;
  titel: string;
  beschreibung: string | null;
  status: AufgabenStatus;
  prioritaet: AufgabenPrioritaet;
  kategorie: string | null;
  faelligAm: Date | null;
  erledigtAm: Date | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  kontaktId: string | null;
  emailId: string | null;
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
  mietverhaeltnis: { mieter: { name: string }[] } | null;
  kontakt: { name: string; firma: string | null } | null;
  email: { id: string; betreff: string } | null;
  /** Paket „vorgang“: zugeordnete E-Mails und Dokumente */
  _count?: { emails: number; dokumente: number };
}

export interface TabellenAufgabe extends Pick<AufgabeZeile, "id" | "titel" | "beschreibung" | "status" | "prioritaet" | "kategorie" | "faelligAm" | "wohnobjektId" | "wohnungId" | "wohnobjekt" | "wohnung"> {
  erledigtAm?: Date;
  /** Name des zuständigen Kontakts */
  zustaendig?: string;
  /** „Mietverhältnis Erika Mustermann“ */
  mieter?: string;
  /** E-Mail, aus der die Aufgabe entstand */
  email?: { id: string; betreff: string };
  /** „2 E-Mails und 1 Dokument“ */
  zugeordnet?: string;
  /** nur mit Schreibrecht: Version und die Verweise für den Dialog */
  bearbeiten?: Pick<AufgabeZeile, "version" | "mietverhaeltnisId" | "kontaktId" | "emailId">;
  /** Satz für die Rückfrage beim Löschen */
  hinweis?: string;
}

export function tabellenAufgabe(a: AufgabeZeile, rechte: { schreiben: boolean; loeschen: boolean }): TabellenAufgabe {
  // Die E-Mail, aus der die Aufgabe entstand, steht schon mit Betreff da.
  const zugeordnet = a._count && postText({ ...a._count, emails: Math.max(0, a._count.emails - (a.email ? 1 : 0)) });
  const hinweis = rechte.loeschen && a._count && postBleibtText(a._count);
  return {
    id: a.id,
    titel: a.titel,
    beschreibung: a.beschreibung,
    status: a.status,
    prioritaet: a.prioritaet,
    kategorie: a.kategorie,
    faelligAm: a.faelligAm,
    wohnobjektId: a.wohnobjektId,
    wohnungId: a.wohnungId,
    wohnobjekt: a.wohnobjekt && { name: a.wohnobjekt.name },
    wohnung: a.wohnung && { bezeichnung: a.wohnung.bezeichnung, wohnobjekt: { name: a.wohnung.wohnobjekt.name } },
    ...(a.erledigtAm && a.status === "ERLEDIGT" && { erledigtAm: a.erledigtAm }),
    ...(a.kontakt && { zustaendig: kontaktAnzeigeName(a.kontakt) }),
    ...(a.mietverhaeltnis && { mieter: `Mietverhältnis ${a.mietverhaeltnis.mieter.map((m) => m.name).join(", ")}` }),
    ...(a.email && { email: { id: a.email.id, betreff: a.email.betreff } }),
    ...(zugeordnet && { zugeordnet }),
    ...(rechte.schreiben && { bearbeiten: { version: a.version, mietverhaeltnisId: a.mietverhaeltnisId, kontaktId: a.kontaktId, emailId: a.emailId } }),
    ...(hinweis && { hinweis }),
  };
}
