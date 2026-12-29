// Bestätigung einer Nebenkostenabrechnung mit 0,00 € Kosten (Regeln: src/lib/nebenkosten/ohne-kosten.ts). Gilt für das Schreiben, für „versendet“
// bzw. „erledigt“ und für die E-Mail mit dem Schreiben. Bestätigen kann nur ein Mensch in der Web-Oberfläche: Für API-Keys und Assistenten
// fehlt das Feld in REST und MCP, und auch mitgeschickt hilft es ihnen nicht.

import { istOhneKosten, ohneKostenStand, ohneKostenText, OHNE_KOSTEN_FELD, OHNE_KOSTEN_STAND_FELD, type KostenAngaben } from "@/lib/nebenkosten/ohne-kosten";
import { EingabeFehler, RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { jaNeinOpt, optText } from "@/server/dienste/schemata";

/** Felder der Rückfrage für die Schemata der Dienste */
export const ohneKostenFelder = () => ({ [OHNE_KOSTEN_FELD]: jaNeinOpt(), [OHNE_KOSTEN_STAND_FELD]: optText(2000) }) as { ohneKosten: ReturnType<typeof jaNeinOpt>; ohneKostenStand: ReturnType<typeof optText> };

export interface OhneKostenBestaetigung {
  ohneKosten?: boolean;
  ohneKostenStand?: string | null;
}

const WEB = "Bitte zuerst die Kosten eintragen. Soll es wirklich ohne Kosten sein, bestätigt das ein Mensch in der Web-Oberfläche an der Abrechnung.";

/** Lässt eine Abrechnung ohne Kosten nur mit ausdrücklicher Bestätigung des gezeigten Ergebnisses durch; alle anderen immer. */
export function verlangeKostenOderBestaetigung(akteur: Akteur, abrechnungen: readonly KostenAngaben[], b: OhneKostenBestaetigung): void {
  const betroffen = abrechnungen.filter(istOhneKosten);
  if (betroffen.length === 0) return;
  const folge = betroffen.map(ohneKostenText).join(" ");
  if (akteur.art !== "sitzung") throw new RegelFehler(`${folge} ${WEB}`);
  if (b.ohneKosten === true && b.ohneKostenStand === ohneKostenStand(betroffen)) return;
  // Die Folge steht schon im Dialog; nur ein inzwischen anderes Ergebnis wird hier genannt.
  throw new EingabeFehler({ [OHNE_KOSTEN_FELD]: b.ohneKosten === true ? `Das Ergebnis hat sich inzwischen geändert. ${folge} Bitte die Seite neu laden und neu bestätigen.` : "Bitte zuerst Kosten eintragen oder ausdrücklich bestätigen." });
}

export const KOSTEN_AUSWAHL = { id: true, art: true, umlagefaehigCent: true, vorauszahlungenCent: true, ergebnisCent: true } as const;

/** Abrechnungen ohne Kosten, deren erzeugtes Schreiben unter diesen Dokumenten ist (für die E-Mail). */
export async function schreibenOhneKosten(dokumentIds: readonly string[]): Promise<KostenAngaben[]> {
  if (dokumentIds.length === 0) return [];
  const liste = await db.abrechnung.findMany({ where: { art: "NEBENKOSTEN", dokumente: { some: { id: { in: [...dokumentIds] }, abrechnungsRolle: "ANSCHREIBEN" } } }, select: KOSTEN_AUSWAHL, orderBy: { id: "asc" } });
  return liste.filter(istOhneKosten);
}
