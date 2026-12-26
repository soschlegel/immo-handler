// Dokumente eines Orts für die Dokumentenliste der Oberfläche (Paket „objektseite“): nur einfache Werte, dieselbe Auswahl für
// die Seite und fürs Nachladen beim Ausklappen. Rechte und Bereich prüfen die Dienste.

import { createHash } from "node:crypto";
import type { Ort } from "@/lib/dokument-ort";
import type { ListenDokument } from "@/lib/dokumente/listen-dokument";
import { vermerkText, type MailVermerk } from "@/lib/mail/vermerk";
import type { Akteur } from "@/server/access/regeln";
import { listeDokumente } from "@/server/dienste/dokumente";
import { versandVermerke } from "@/server/dienste/mail-listen";

export type GeladeneDokumente = Awaited<ReturnType<typeof listeDokumente>>;

export function alsListenDokumente(dokumente: GeladeneDokumente, vermerke?: ReadonlyMap<string, MailVermerk[]>): ListenDokument[] {
  return dokumente.map((d) => ({ ...d.eintrag, version: d.version, notiz: d.notiz, kiStatus: d.kiStatus, anAbrechnung: d.anAbrechnung, titelVorschlag: d.titelVorschlag, versand: vermerke?.get(d.id)?.map(vermerkText) }));
}

/** Kennung des Stands: Ändert sie sich, gilt eine nachgeladene Liste im Browser als veraltet. */
export function listenStand(dokumente: readonly ListenDokument[]): string {
  return createHash("sha256").update(JSON.stringify(dokumente)).digest("hex").slice(0, 16);
}

/** Dieselben Dokumente wie auf der Seite des Orts: am Mietverhältnis mit Schreiben der Abrechnungen, an der Einheit ohne Fotos (Reiter „Exposé“). */
export async function ladeListenDokumente(akteur: Akteur, ort: Ort): Promise<ListenDokument[]> {
  const alle = await listeDokumente(akteur, ort, { mitSchreiben: ort.art === "mietverhaeltnis" });
  const dokumente = ort.art === "wohnung" ? alle.filter((d) => d.kategorie !== "FOTO") : alle;
  const mitVersand = ort.art === "mietverhaeltnis" || ort.art === "abrechnung";
  return alsListenDokumente(dokumente, mitVersand ? await versandVermerke(akteur, dokumente.map((d) => d.id)) : undefined);
}
