"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aktualisiereMeineErinnerungen, markiereAlleGelesen, markiereErinnerungenGelesen, markiereErinnerungGelesen, markiereUngelesen } from "@/server/dienste/erinnerungen";

// Paket „erinnerungen“: nur die eigenen Hinweise; die Rechte prüfen die Dienste (nur Web-Sitzung).

/** Ergebnis von „Gelesen“ bzw. „Alle gelesen“ mit den geänderten Ids für „Rückgängig machen“ (Paket „einstieg“). */
export type GelesenErgebnis = AktionsErgebnis & { ids?: string[] };

export async function markiereGelesenAktion(_: GelesenErgebnis, daten: FormData): Promise<GelesenErgebnis> {
  const a = await fuehreAus((akteur) => markiereErinnerungGelesen(akteur, text(daten, "id")));
  return a.ok ? { ...ergebnis(a), ids: a.wert } : ergebnis(a);
}

/** „Als gelesen“ an einer Sammelzeile: alle Hinweise darin (Paket „feinschliff“). */
export async function markiereBuendelGelesenAktion(ids: string[]): Promise<GelesenErgebnis> {
  const a = await fuehreAus((akteur) => markiereErinnerungenGelesen(akteur, ids));
  return a.ok ? { ...ergebnis(a), ids: a.wert } : ergebnis(a);
}

/** Ohne Formular (Klick auf den Link eines Hinweises): Fehler sind hier ohne Folgen; ohne Rückgängig. */
export async function markiereGelesenBeimOeffnen(id: string): Promise<void> {
  await fuehreAus((akteur) => markiereErinnerungGelesen(akteur, id));
}

export async function markiereAlleGelesenAktion(): Promise<GelesenErgebnis> {
  const a = await fuehreAus((akteur) => markiereAlleGelesen(akteur));
  return a.ok ? { ...ergebnis(a), ids: a.wert } : ergebnis(a);
}

/** „Rückgängig machen“: genau diese eigenen Hinweise wieder ungelesen. */
export async function markiereUngelesenAktion(ids: string[]): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => markiereUngelesen(akteur, ids)));
}

export async function jetztPruefenAktion(): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aktualisiereMeineErinnerungen(akteur)));
}
