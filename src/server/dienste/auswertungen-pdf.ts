// PDF einer Auswertung (Paket „auswertungen“): entsteht beim Abruf aus denselben Daten wie die Seite und wird nicht abgelegt. Nur ein
// Mensch über die Web-Sitzung, ab VIEWER; eingeschränkte Personen nur ihr Bereich. Jeder Abruf steht im AuditLog.

import { THEMA_TITEL, wahlAusPfad, zeitraumText, type AuswertungsWahl } from "@/lib/auswertungen/wahl";
import { sichererTeil } from "@/lib/belege/dateinamen";
import { heute } from "@/lib/datum";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { auswertungPdf } from "@/server/auswertungen/pdf";
import { db } from "@/server/db";
import { ladeAuswertung, ladeUmfang, type Umfang } from "./auswertungen";

export const MELDUNG_NUR_WEB_AUSWERTUNG = "Das PDF einer Auswertung erzeugt ein Mensch in der Web-Oberfläche.";

function leseWahl(akteur: Akteur, teile: readonly string[]): AuswertungsWahl {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_AUSWERTUNG);
  const wahl = wahlAusPfad(teile, heute().getUTCFullYear());
  if (!wahl) throw new NichtGefundenFehler("Diese Auswertung gibt es nicht.");
  return wahl;
}

function dateinameZu(wahl: AuswertungsWahl, u: Pick<Umfang, "bereichTitel" | "eigentuemer">): string {
  const teile = [THEMA_TITEL[wahl.thema], zeitraumText(wahl).replace("–", "-"), wahl.ort ? sichererTeil(u.bereichTitel, 60) : null, u.eigentuemer ? sichererTeil(u.eigentuemer.name, 40) : null];
  return `${["Auswertung", ...teile.filter((t): t is string => Boolean(t)).map((t) => t.replace(/\s+/g, "-"))].join("_")}.pdf`;
}

/** Name und Typ für die Dateiansicht: gleiche Rechte wie der Abruf, ohne Rechnung und ohne AuditLog */
export async function auswertungPdfAngaben(akteur: Akteur, teile: readonly string[]): Promise<{ dateiname: string; mimeTyp: string }> {
  const wahl = leseWahl(akteur, teile);
  return { dateiname: dateinameZu(wahl, await ladeUmfang(akteur, wahl)), mimeTyp: "application/pdf" };
}

/** Den Platz für Exporte belegt die Route. */
export async function erzeugeAuswertungPdf(akteur: Akteur, teile: readonly string[]): Promise<{ inhalt: Buffer; dateiname: string; mimeTyp: string }> {
  const wahl = leseWahl(akteur, teile);
  const a = await ladeAuswertung(akteur, wahl);
  const inhalt = await auswertungPdf(a);
  await auditEintrag(db, akteur, "exportieren", "Auswertung", wahl.thema, { format: "pdf", von: wahl.von, bis: wahl.bis, ort: wahl.ort ? `${wahl.ort.art}:${wahl.ort.id}` : null, eigentuemerId: wahl.eigentuemerId });
  return { inhalt, dateiname: dateinameZu(wahl, a), mimeTyp: "application/pdf" };
}
