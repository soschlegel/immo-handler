// Mieter-Bereich: abgeschlossene Übergabeprotokolle des eigenen Mietverhältnisses (lesen, mit Fotos und Unterschriften).
// Filter des Mieter-Portals (erlaubte Mietverhältnisse aus den aktiven Zugängen) in jeder Abfrage; Entwürfe, fremde
// Protokolle und Unbekanntes ergeben 404. Zählerstände anderer Quellen sehen Mieter nicht: Die Ansicht zeigt nur die im
// Protokoll festgehaltenen Stände.

import type { Prisma } from "@/generated/prisma/client";
import { NichtGefundenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { erlaubteMietverhaeltnisse, sichtbaresDokument } from "./mieterportal";
import { leseProtokollDatei } from "./uebergabe-dateien";
import { protokollAnsicht, type ProtokollAnsicht } from "./uebergabe-ansicht";
import { ladeProtokoll } from "./uebergabeprotokolle";

const UNBEKANNT = "Nicht gefunden.";

function sichtbar(mvIds: string[]): Prisma.UebergabeprotokollWhereInput {
  return { status: "ABGESCHLOSSEN", mietverhaeltnisId: { in: mvIds } };
}

/** Abgeschlossene Protokolle eines eigenen Mietverhältnisses (Kopfdaten). */
export async function listeMeineUebergaben(akteur: Akteur, mietverhaeltnisId: string) {
  const erlaubt = await erlaubteMietverhaeltnisse(akteur);
  if (!erlaubt.includes(mietverhaeltnisId)) throw new NichtGefundenFehler(UNBEKANNT);
  return db.uebergabeprotokoll.findMany({
    where: { ...sichtbar([mietverhaeltnisId]) },
    select: { id: true, art: true, datum: true, abgeschlossenAm: true },
    orderBy: [{ datum: "asc" }],
  });
}

/** Ein abgeschlossenes Protokoll des eigenen Mietverhältnisses. Die Zähler der Wohnung erscheinen nur, soweit festgehalten. */
export async function holeMeineUebergabe(akteur: Akteur, mietverhaeltnisId: string, id: string): Promise<ProtokollAnsicht> {
  const erlaubt = await erlaubteMietverhaeltnisse(akteur);
  if (!erlaubt.includes(mietverhaeltnisId)) throw new NichtGefundenFehler(UNBEKANNT);
  try {
    const p = await ladeProtokoll({ id, ...sichtbar([mietverhaeltnisId]) });
    // Das PDF nur, wenn das Dokument für den Mieter sichtbar ist (Auslieferung über /api/mein/dokumente/…).
    const pdf = p.dokumentId
      ? await db.dokument.findFirst({ where: { id: p.dokumentId, ...sichtbaresDokument([mietverhaeltnisId]) }, select: { id: true } })
      : null;
    // Der Scan der Papier-Unterschriften nur, wenn er für den Mieter freigegeben ist.
    const scan = p.papierDokument
      ? await db.dokument.findFirst({ where: { id: p.papierDokument.id, ...sichtbaresDokument([mietverhaeltnisId]) }, select: { id: true } })
      : null;
    // Nur festgehaltene Angaben; die Zählerliste der Wohnung (mit Ständen anderer Quellen) geht nicht hinaus.
    return { ...protokollAnsicht({ ...p, zaehler: [], papierDokument: scan ? p.papierDokument : null }), dokumentId: pdf?.id ?? null };
  } catch (fehler) {
    if (fehler instanceof NichtGefundenFehler) throw new NichtGefundenFehler(UNBEKANNT);
    throw fehler;
  }
}

/** Prüfung vor jedem Abruf: Foto eines sichtbaren Protokolls (über alle eigenen Mietverhältnisse). Name und Typ für die Dateiansicht, ohne Inhalt und ohne Eintrag im AuditLog. */
export async function meinUebergabeFotoAngaben(akteur: Akteur, protokollId: string, fotoId: string) {
  const ids = await erlaubteMietverhaeltnisse(akteur);
  const f = await db.protokollFoto.findFirst({
    where: { id: fotoId, protokollId, protokoll: sichtbar(ids) },
    select: { sha256: true, mimeTyp: true, dateiname: true },
  });
  if (!f) throw new NichtGefundenFehler(UNBEKANNT);
  return f;
}

/** Datei eines Fotos aus einem sichtbaren Protokoll. */
export async function ladeMeinUebergabeFoto(akteur: Akteur, protokollId: string, fotoId: string) {
  const f = await meinUebergabeFotoAngaben(akteur, protokollId, fotoId);
  return leseProtokollDatei(f.sha256, f.mimeTyp, f.dateiname);
}

/** Unterschrift eines sichtbaren Protokolls als PNG. */
export async function ladeMeineUebergabeUnterschrift(akteur: Akteur, protokollId: string, rolle: string) {
  const ids = await erlaubteMietverhaeltnisse(akteur);
  if (rolle !== "vermieter" && rolle !== "mieter") throw new NichtGefundenFehler(UNBEKANNT);
  const p = await db.uebergabeprotokoll.findFirst({
    where: { id: protokollId, ...sichtbar(ids) },
    select: { unterschriftVermieterSha: true, unterschriftMieterSha: true },
  });
  const sha = rolle === "vermieter" ? p?.unterschriftVermieterSha : p?.unterschriftMieterSha;
  if (!sha) throw new NichtGefundenFehler(UNBEKANNT);
  return leseProtokollDatei(sha, "image/png", `unterschrift-${rolle}.png`);
}
