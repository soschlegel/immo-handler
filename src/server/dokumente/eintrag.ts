// Aus gespeicherten Dokumenten Einträge für Dokumentauswahl und Dokumentenliste machen (Paket „dokumente2“): einfache Werte,
// Unterschrift aus den Verknüpfungen, Vorgang aus dem AuditLog. Rechte und Bereich prüft der Aufrufer (Dienst).

import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe } from "@/lib/datum";
import { ortVon } from "@/lib/dokument-ort";
import type { DokumentEintrag, Unterschrift } from "@/lib/dokumente/eintrag";
import { db, type Tx } from "@/server/db";

export const EINTRAG_AUSWAHL = {
  id: true,
  titel: true,
  kategorie: true,
  datum: true,
  erstelltAm: true,
  dateiname: true,
  mimeTyp: true,
  groesse: true,
  fuerMieter: true,
  abrechnungsRolle: true,
  wohnobjektId: true,
  wohnungId: true,
  mietverhaeltnisId: true,
  abrechnungId: true,
  abrechnung: { select: { id: true, jahr: true } },
  vertragsunterschrift: { select: { vermieterUnterschrieben: true, mieterUnterschrieben: true } },
  mietvertragsentwuerfe: { select: { id: true }, take: 1 },
  aufhebungsvertraege: { select: { id: true }, take: 1 },
} as const satisfies Prisma.DokumentSelect;

export type EintragRoh = Prisma.DokumentGetPayload<{ select: typeof EINTRAG_AUSWAHL }>;

export const NEUESTE_ZUERST = [{ datum: { sort: "desc", nulls: "last" } }, { erstelltAm: "desc" }, { id: "asc" }] as const satisfies Prisma.DokumentOrderByWithRelationInput[];

/**
 * Vorgang, aus dem die App ein Dokument erzeugt hat („Abrechnung:<id>“). Das AuditLog hält ihn fest: „exportieren“ (Schreiben)
 * bzw. „erzeugen“ (Mietvertrag, Finanzierungsübersicht) mit der Id des Dokuments; Exposés über die Herkunft beim Anlegen. Am
 * Schaden entstehen verschiedene Schreiben (Auftrag, Terminankündigung) unter derselben Id – sie bekommen je ihre eigene, damit sie
 * als erzeugt gelten, aber nie als Fassungen voneinander.
 */
export async function ladeVorgaenge(client: Tx | typeof db, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const liste = [...ids];
  const erzeugt = await client.$queryRaw<{ dokumentId: string; art: string; id: string }[]>`
    SELECT details->>'dokumentId' AS "dokumentId", "objektArt" AS art, "objektId" AS id
    FROM "AuditLog"
    WHERE aktion IN ('exportieren', 'erzeugen') AND details->>'dokumentId' = ANY(${liste})`;
  const exposes = await client.$queryRaw<{ dokumentId: string; herkunft: string }[]>`
    SELECT a."objektId" AS "dokumentId", a.details->>'herkunft' AS herkunft
    FROM "AuditLog" a JOIN "Dokument" d ON d.id = a."objektId" AND d.kategorie = 'EXPOSE'
    WHERE a."objektArt" = 'Dokument' AND a.aktion = 'anlegen' AND a."objektId" = ANY(${liste}) AND a.details->>'herkunft' LIKE 'Expose:%'`;
  return new Map([
    ...exposes.map((x) => [x.dokumentId, x.herkunft] as const),
    ...erzeugt.map((x) => [x.dokumentId, x.art === "Schaden" ? `Schaden:${x.id}:${x.dokumentId}` : `${x.art}:${x.id}`] as const),
  ]);
}

function unterschriftVon(d: EintragRoh): Unterschrift | null {
  const u = d.vertragsunterschrift;
  if (u) return u.vermieterUnterschrieben && u.mieterUnterschrieben ? "unterschrieben" : "teilweise";
  return d.mietvertragsentwuerfe.length > 0 || d.aufhebungsvertraege.length > 0 ? "entwurf" : null;
}

/** Einträge in der Reihenfolge der Zeilen; Vorgänge gesammelt in einer Abfrage. */
export async function zuEintraegen(client: Tx | typeof db, zeilen: readonly EintragRoh[]): Promise<DokumentEintrag[]> {
  const vorgaenge = await ladeVorgaenge(client, zeilen.map((d) => d.id));
  return zeilen.map((d) => ({
    id: d.id,
    titel: d.titel,
    kategorie: d.kategorie,
    datum: d.datum ? datumZuEingabe(d.datum) : null,
    erstelltAm: d.erstelltAm.toISOString(),
    dateiname: d.dateiname,
    mimeTyp: d.mimeTyp,
    groesse: d.groesse,
    ort: ortVon(d),
    abrechnungsRolle: d.abrechnungsRolle,
    abrechnungJahr: d.abrechnung?.jahr ?? null,
    fuerMieter: d.fuerMieter,
    unterschrift: unterschriftVon(d),
    vorgang: vorgaenge.get(d.id) ?? null,
  }));
}
