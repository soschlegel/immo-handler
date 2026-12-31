// Beispieldaten, Teil Kontoabgleich (Paket „konto“): gemerkte Zuordnungen und eine Regel, passend zur erfundenen
// Datei `e2e/daten/kontoauszug-beispiel.csv` (Umsätze November/Dezember 2026). Ein Import dieser Datei zeigt dann
// sichere Treffer (Miete Aylin Demir, Darlehensrate, Hausgeld mit Rücklage, Grundsteuer-Rate), eine automatisch
// verknüpfte, schon gebuchte Miete (Erika Mustermann, Paket „abgleich“), Vorschläge (fremder Zahler mit Warmmiete, Sonderumlage,
// Abrechnungsergebnis, Kautionseingang über den Namen, Weiterleitung auf das Kautionskonto, Habenzins) und
// Übergangenes (Abgeltungsteuer per Regel). Paket „aufteilen“: eine gemeinsame Grundsteuer-Lastschrift für WE 2 und WE 3
// (Kassenzeichen 22/123/99001, 142,62 € = ein Viertel von 384,10 € + 186,40 €) kommt – Paket „konto3“ – als erkannte
// gemeinsame Lastschrift mit fertigem Aufteilungs-Vorschlag in die Prüfliste und lässt sich dort prüfen und merken; ein
// zweiter Import bucht nichts doppelt.
// Alle Namen und IBANs sind erfunden (Test-IBANs mit gültiger Prüfziffer). Mehrfach aufrufbar.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeKontoRegelAn, legeKontoZuordnungAn } from "@/server/dienste/kontoabgleich-zuordnungen";

export const BEISPIEL_IBAN = {
  aylin: "DE02120300000000202051",
  erika: "DE02700100800030876808",
  bank: "DE02300209000106531065",
  hausverwaltung: "DE02100500000054540402",
  gemeinde: "DE02370502990000684712",
} as const;

export async function legeKontoabgleichBeispieleAn(a: Akteur) {
  if (await db.kontoZuordnung.findFirst({ where: { art: "HAUSGELD", schluessel: "3340000001" }, select: { id: true } })) return;
  const mv = (name: string) => db.mietverhaeltnis.findFirst({ where: { mieter: { some: { name } } }, orderBy: { beginn: "desc" }, select: { id: true } });
  const aylin = await mv("Aylin Demir");
  const erika = await mv("Erika Mustermann");
  const darlehen = await db.darlehen.findFirst({ where: { darlehensnummer: "DL-4471-0815" }, select: { id: true, wohnungId: true } });
  if (aylin) await legeKontoZuordnungAn(a, { art: "MIETVERHAELTNIS", mietverhaeltnisId: aylin.id, iban: BEISPIEL_IBAN.aylin });
  if (erika) await legeKontoZuordnungAn(a, { art: "MIETVERHAELTNIS", mietverhaeltnisId: erika.id, iban: BEISPIEL_IBAN.erika });
  if (darlehen) await legeKontoZuordnungAn(a, { art: "DARLEHEN", darlehenId: darlehen.id, iban: BEISPIEL_IBAN.bank });
  const we1 = darlehen?.wohnungId ?? (await db.wohnung.findFirst({ where: { bezeichnung: "WE 1", wohnobjekt: { name: "Lindenhof" } }, select: { id: true } }))?.id;
  if (we1) {
    await legeKontoZuordnungAn(a, { art: "HAUSGELD", wohnungId: we1, schluessel: "33.40000001", iban: BEISPIEL_IBAN.hausverwaltung, betrag: "310" });
    await legeKontoZuordnungAn(a, { art: "GRUNDSTEUER", wohnungId: we1, schluessel: "22/123/45678", iban: BEISPIEL_IBAN.gemeinde });
  }
  await legeKontoRegelAn(a, { art: "STICHWORT", wert: "Abgeltungsteuer" });
}
