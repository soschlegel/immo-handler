// Woher ein Mietverhältnis kommt (Paket „wegweiser“): Neuvermietung und Interessent, aus denen es entstand, und ob der Mietvertrag noch fehlt.
// Nur lesen, ab VIEWER. Verweise gibt es nur, wenn die Person das Ziel öffnen darf: Neuvermietung und Interessent gehören zur Einheit, die
// Vertragsbedingungen sehen nur Bearbeiter in der Web-Oberfläche (wie vertragsbedingungen.ts).

import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { darfAmOrt, verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { UNBEKANNT_NEUVERMIETUNG } from "./neuvermietungen";

const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";

export interface Herkunft {
  neuvermietung: { id: string; begonnenAm: Date } | null;
  interessentId: string | null;
  /** Adresse der Vertragsbedingungen; null = keine oder ohne Recht */
  bedingungenHref: string | null;
}

/** Adresse der Vertragsbedingungen einer Neuvermietung, wenn es dort etwas zu sehen oder festzulegen gibt und die Person sie öffnen darf. */
export async function bedingungenAdresse(akteur: Akteur, neuvermietungId: string): Promise<string | null> {
  verlangeLesen(akteur);
  const n = await db.neuvermietung.findUnique({ where: { id: neuvermietungId }, select: { wohnungId: true, abgeschlossenAm: true, vertragsbedingungen: true, wohnung: { select: { art: true } } } });
  if (!n) throw new NichtGefundenFehler(UNBEKANNT_NEUVERMIETUNG);
  await verlangeOrt(akteur, { wohnungId: n.wohnungId }, "lesen", UNBEKANNT_NEUVERMIETUNG);
  if (akteur.art !== "sitzung" || !darfSchreiben(akteur)) return null;
  // Für Stellplätze gibt es keinen Mustertext; an einer abgeschlossenen Neuvermietung zählen nur gespeicherte Bedingungen.
  if (n.wohnung.art === "STELLPLATZ" || (n.abgeschlossenAm !== null && n.vertragsbedingungen === null)) return null;
  return (await darfAmOrt(akteur, { wohnungId: n.wohnungId }, "aendern")) ? `/neuvermietungen/${neuvermietungId}/bedingungen` : null;
}

/** Neuvermietung und Interessent, aus denen das Mietverhältnis entstand; null = von Hand angelegt oder ohne Recht an der Einheit. */
export async function holeHerkunft(akteur: Akteur, mietverhaeltnisId: string): Promise<Herkunft | null> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const [neuvermietung, interessent] = await Promise.all([
    db.neuvermietung.findFirst({ where: { mietverhaeltnisId }, select: { id: true, wohnungId: true, begonnenAm: true }, orderBy: [{ begonnenAm: "desc" }, { id: "asc" }] }),
    db.interessent.findFirst({ where: { mietverhaeltnisId }, select: { id: true, wohnungId: true }, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }] }),
  ]);
  const wohnungId = neuvermietung?.wohnungId ?? interessent?.wohnungId;
  if (!wohnungId || !(await darfAmOrt(akteur, { wohnungId }, "lesen"))) return null;
  return {
    neuvermietung: neuvermietung && { id: neuvermietung.id, begonnenAm: neuvermietung.begonnenAm },
    interessentId: interessent?.id ?? null,
    bedingungenHref: neuvermietung ? await bedingungenAdresse(akteur, neuvermietung.id) : null,
  };
}

/** Gibt es zum Mietverhältnis noch gar keinen Mietvertrag: keinen Entwurf, kein unterschriebenes Exemplar und kein Dokument „Mietvertrag“? */
export async function mietvertragFehlt(akteur: Akteur, mietverhaeltnisId: string): Promise<boolean> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const zahlen = await Promise.all([
    db.mietvertragsentwurf.count({ where: { mietverhaeltnisId } }),
    db.vertragsunterschrift.count({ where: { mietverhaeltnisId, art: "VERTRAG" } }),
    db.dokument.count({ where: { mietverhaeltnisId, kategorie: "MIETVERTRAG" } }),
  ]);
  return zahlen.every((n) => n === 0);
}
