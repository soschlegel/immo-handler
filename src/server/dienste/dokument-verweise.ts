// Verweise auf ein Dokument als Beleg (Buchung, Vertrag, Abrechnungsposten): Beim Löschen des Dokuments entfallen sie
// (onDelete: SetNull). Die Rückfrage nennt sie; gezählt wird nur, was die Person sehen darf (Sicht aus sicht.ts).

import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, ladeSicht, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { verlangeDokumentImBereich } from "./dokumente";

export interface BelegVerweise {
  buchungen: number;
  vertraege: number;
  abrechnungsposten: number;
  /** Paket „steuer2“: Abschreibungsreihen */
  abschreibungen: number;
}

/** Zahl der sichtbaren Buchungen, Verträge und Abrechnungsposten, die dieses Dokument als Beleg nennen. */
export async function belegVerweiseAufDokument(akteur: Akteur, dokumentId: string): Promise<BelegVerweise> {
  verlangeLesen(akteur);
  await verlangeDokumentImBereich(akteur, dokumentId, "lesen");
  const s = await ladeSicht(akteur);
  const [buchungen, vertraege, abrechnungsposten, abschreibungen] = await Promise.all([
    db.buchung.count({ where: undBereich({ dokumentId }, objektOderWohnungBedingung(s)) }),
    db.vertrag.count({ where: undBereich({ dokumentId }, objektOderWohnungBedingung(s)) }),
    db.abrechnungsposten.count({ where: undBereich({ dokumentId }, s.bereich ? { abrechnung: anWohnungBedingung(s) } : undefined) }),
    db.abschreibung.count({ where: undBereich({ dokumentId }, objektOderWohnungBedingung(s)) }),
  ]);
  return { buchungen, vertraege, abrechnungsposten, abschreibungen };
}

/** Text für die Rückfrage, z. B. „Es ist Beleg zu 2 Buchungen und 1 Vertrag; dort entfällt der Verweis.“ (sonst null). */
export function belegVerweisText(v: BelegVerweise): string | null {
  const teile = [
    v.buchungen > 0 ? `${v.buchungen} ${v.buchungen === 1 ? "Buchung" : "Buchungen"}` : null,
    v.vertraege > 0 ? `${v.vertraege} ${v.vertraege === 1 ? "Vertrag" : "Verträgen"}` : null,
    v.abrechnungsposten > 0 ? `${v.abrechnungsposten} ${v.abrechnungsposten === 1 ? "Abrechnungsposten" : "Abrechnungsposten"}` : null,
    v.abschreibungen > 0 ? `${v.abschreibungen} ${v.abschreibungen === 1 ? "Abschreibung" : "Abschreibungen"}` : null,
  ].filter((t): t is string => t !== null);
  if (teile.length === 0) return null;
  const liste = teile.length === 1 ? teile[0] : `${teile.slice(0, -1).join(", ")} und ${teile[teile.length - 1]}`;
  return `Es ist Beleg zu ${liste}; dort entfällt der Verweis (die Einträge selbst bleiben).`;
}
