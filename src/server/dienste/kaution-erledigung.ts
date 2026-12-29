// Kaution ausdrücklich als erledigt markieren (Paket „kaution2“), ohne das Schreiben „Abrechnung der Mietkaution“ – für
// Fälle, die der gerechnete Status nicht von selbst erkennt: Kaution nie erfasst, bar zurückgegeben, alte Mietverhältnisse
// ohne Bewegungen, ein Rest, der bewusst stehen bleibt. Regeln zum Status: src/lib/kaution/regeln.ts (Regel 6).
//
// Regeln:
// - Rechte wie Bewegungen: ab EDITOR im Bereich, auch per Schreib-Key (REST, MCP); auch das Zurücknehmen (es löscht keine
//   Buchung und keine Bewegung, nur die Markierung).
// - Nur an einem beendeten Mietverhältnis (Ende ≤ heute) im Bestand; Datum zwischen Mietbeginn und heute, Begründung Pflicht.
// - Nicht, wenn die Kaution schon als zurückgezahlt gilt oder schon markiert ist (422). Ein Guthaben ist kein Hindernis: Es
//   bleibt mit Betrag sichtbar, das AuditLog nennt es.

import { z } from "zod";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { istBeendet, kautionsStand, kautionStatus } from "@/lib/kaution/regeln";
import { EingabeFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ladeMvImBestand } from "@/server/mietkonto/mv";
import { pruefe } from "./gemeinsam";
import { erledigeKautionsAufgabeInTx, ladeKautionsDaten, MV_UNBEKANNT, sperreMv } from "./kaution";
import { datumPflicht, pflichtText } from "./schemata";

export const MELDUNG_NOCH_NICHT_BEENDET =
  "Das Mietverhältnis ist noch nicht beendet. Als erledigt markieren lässt sich die Kaution erst ab dem letzten Tag der Mietzeit; bitte zuerst das Ende eintragen.";
export const MELDUNG_SCHON_ZURUECKGEZAHLT = "Die Kaution ist schon zurückgezahlt; es gibt nichts zu markieren.";
export const MELDUNG_SCHON_ERLEDIGT = "Die Kaution ist schon als erledigt markiert. Zum Ändern die Markierung zuerst zurücknehmen.";
export const MELDUNG_NICHT_ERLEDIGT = "Die Kaution ist nicht als erledigt markiert.";

export const erledigungSchema = z.object({
  datum: datumPflicht("Bitte angeben, seit wann die Kaution erledigt ist."),
  grund: pflichtText("Bitte kurz begründen, z. B. „bar zurückgegeben bei der Übergabe“.", 500),
});

/** Markiert die Kaution als erledigt; liefert das Guthaben, das noch in der App steht. */
export async function markiereKautionErledigt(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(erledigungSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    await ladeMvImBestand(tx, mietverhaeltnisId);
    await sperreMv(tx, mietverhaeltnisId);
    const { mv, bewegungen } = await ladeKautionsDaten(tx, mietverhaeltnisId);
    const stichtag = heute();
    if (!istBeendet(mv.ende, stichtag)) throw new RegelFehler(MELDUNG_NOCH_NICHT_BEENDET);
    if (mv.kautionErledigung) throw new RegelFehler(MELDUNG_SCHON_ERLEDIGT);
    const stand = kautionsStand(mv.kautionCent, bewegungen);
    const status = kautionStatus({ abgerechnetAm: mv.kaution?.abgerechnetAm ?? null, erledigtAm: null, ende: mv.ende }, stand, stichtag);
    if (status === "zurueckgezahlt") throw new RegelFehler(MELDUNG_SCHON_ZURUECKGEZAHLT);
    if (d.datum.getTime() > stichtag.getTime()) throw new EingabeFehler({ datum: "Das Datum darf nicht in der Zukunft liegen." });
    if (d.datum.getTime() < mv.beginn.getTime()) throw new EingabeFehler({ datum: `Das Datum darf nicht vor dem Mietbeginn (${formatiereDatum(mv.beginn)}) liegen.` });
    const e = await tx.kautionErledigung.create({ data: { mietverhaeltnisId, datum: d.datum, grund: d.grund } });
    await auditEintrag(tx, akteur, "kaution-erledigt", "KautionErledigung", e.id, {
      mietverhaeltnisId,
      datum: datumZuEingabe(d.datum),
      grund: d.grund,
      guthabenCent: stand.guthabenCent,
    });
    await erledigeKautionsAufgabeInTx(tx, akteur, mietverhaeltnisId);
    return { mietverhaeltnisId, datum: e.datum, grund: e.grund, guthabenCent: stand.guthabenCent };
  });
}

/** Nimmt die Markierung zurück; der Status wird wieder aus den Bewegungen gerechnet. */
export async function nimmKautionErledigtZurueck(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeSchreiben(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    await sperreMv(tx, mietverhaeltnisId);
    const e = await tx.kautionErledigung.findUnique({ where: { mietverhaeltnisId } });
    if (!e) throw new RegelFehler(MELDUNG_NICHT_ERLEDIGT);
    await tx.kautionErledigung.delete({ where: { id: e.id } });
    await auditEintrag(tx, akteur, "kaution-erledigt-zuruecknehmen", "KautionErledigung", e.id, { mietverhaeltnisId, datum: datumZuEingabe(e.datum), grund: e.grund });
    return { mietverhaeltnisId };
  });
}
