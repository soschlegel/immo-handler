// Gespeicherter Verweis auf ein Dokument, das nicht mehr zur Auswahl steht (Paket „nacharbeit8“), z. B. ein Beleg, der inzwischen
// an einer anderen Einheit hängt. Regel für alle Dienste: Ort und Eignung prüft der Dienst nur, wenn der Verweis neu gewählt
// oder gewechselt wird. Bleibt er, wie er gespeichert ist, gehen alle übrigen Änderungen durch. Reine Funktionen.

import { ortText, type DokumentEintrag } from "./eintrag";
import type { Verwendung } from "./passend";

/** true: ein anderes Dokument als gespeichert – dann muss es geprüft werden (leer, fehlend und unverändert nicht). */
export function verweisGewechselt(neu: string | null | undefined, gespeichert: string | null | undefined): neu is string {
  return Boolean(neu) && neu !== (gespeichert ?? null);
}

const BELEGE: ReadonlySet<Verwendung> = new Set(["buchungsbeleg", "abschreibungsbeleg", "anschaffungsbeleg", "vertragsbeleg"]);

/**
 * Hinweis am Feld: „Dieser Beleg liegt inzwischen an der Einheit WE 2, Lindenhof; er bleibt verknüpft.“ Ohne `dokument`
 * (gelöscht oder außerhalb des Bereichs der Person) nennt er keinen Ort.
 */
export function nichtInAuswahlText(verwendung: Verwendung, dokument: Pick<DokumentEintrag, "ort" | "abrechnungJahr"> | null): string {
  const [was, es] = BELEGE.has(verwendung) ? ["Dieser Beleg", "er"] : ["Dieses Dokument", "es"];
  const ort = dokument && ortText(dokument, { mehrereOrte: true, mehrereObjekte: true, mehrereMietverhaeltnisse: true });
  return `${was} ${ort ? `liegt inzwischen ${ort}` : "steht hier nicht mehr zur Auswahl"}; ${es} bleibt verknüpft.`;
}
