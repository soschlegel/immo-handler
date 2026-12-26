// Zugriff auf die Artikel und Regeln der eigenen Notizen (Paket „wissen“). Reine Funktionen.

import { WISSEN_ARTIKEL } from "./artikel";
import { WISSEN_THEMEN, type WissenArtikel } from "./typ";

export function findeArtikel(id: string | null | undefined): WissenArtikel | undefined {
  return id ? WISSEN_ARTIKEL.find((a) => a.id === id) : undefined;
}

/** Artikel nach Themen in Anzeige-Reihenfolge. */
export function nachThemen(): { id: string; titel: string; artikel: WissenArtikel[] }[] {
  return WISSEN_THEMEN.map((t) => ({ id: t.id, titel: t.titel, artikel: WISSEN_ARTIKEL.filter((a) => a.thema === t.id) }));
}

export const artikelHref = (id: string) => `/wissen/${id}`;

/** Wo eine Notiz steht: an ihrem Artikel, ohne (oder nach dessen Wegfall) unter „Sonstiges“ in der Übersicht. */
export function notizHref(n: { id: string; artikelId: string | null }): string {
  return `${findeArtikel(n.artikelId) ? artikelHref(n.artikelId!) : "/wissen"}#notiz-${n.id}`;
}

/** „Prüfen am“ ist überschritten ab dem Tag danach. Beispiel: prüfen am 31.12.2026 → ab 01.01.2027. */
export function pruefungFaellig(pruefenAm: Date | null, heute: Date): boolean {
  return pruefenAm !== null && pruefenAm.getTime() < heute.getTime();
}
