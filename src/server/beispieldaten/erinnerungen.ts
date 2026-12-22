// Beispieldaten, Teil Erinnerungen (Paket „erinnerungen“): damit Glocke und „Was steht an“ etwas zeigen – eine
// überfällige Aufgabe in der Musterstraße (die sieht auch die Person mit eingeschränkter Sicht), ein Vertrag mit
// Kündigungstermin in drei Wochen und ein Darlehen, dessen Zinsbindung in einem halben Jahr endet (beides relativ zu
// heute). Mietrückstände kommen aus dem Teil Mietkonto. Danach ein Abgleich ohne Mitteilungen. Legt nichts doppelt an.

import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeAufgabeAn } from "@/server/dienste/aufgaben";
import { legeDarlehenAn } from "@/server/dienste/darlehen";
import { legeVertragAn } from "@/server/dienste/vertraege";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";

const AUFGABE = "Treppenhausbeleuchtung reparieren lassen";
const VERTRAG = "Gartenpflege (Beispiel)";
const BANK = "Beispiel-Sparkasse";

export async function legeErinnerungsBeispieleAn(a: Akteur): Promise<void> {
  const h = heute();
  const muster = await db.wohnung.findFirst({ where: { wohnobjekt: { name: "Musterstraße 5" } }, select: { id: true, wohnobjektId: true }, orderBy: { bezeichnung: "asc" } });
  const linden = await db.wohnobjekt.findFirst({ where: { name: { startsWith: "Lindenhof" } }, select: { id: true } });
  if (muster && !(await db.aufgabe.findFirst({ where: { titel: AUFGABE }, select: { id: true } }))) {
    await legeAufgabeAn(a, { wohnobjektId: muster.wohnobjektId, titel: AUFGABE, kategorie: "Reparatur", prioritaet: "HOCH", faelligAm: datumZuEingabe(plusTage(h, -5)) });
  }
  if (linden && !(await db.vertrag.findFirst({ where: { name: VERTRAG }, select: { id: true } }))) {
    // Ende in rund 50 Tagen, ein Monat Frist → Kündigung bis in rund drei Wochen.
    const ende = new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + 2, 0));
    await legeVertragAn(a, {
      wohnobjektId: linden.id,
      kategorie: "WARTUNG",
      name: VERTRAG,
      anbieter: "Grünpflege Beispiel",
      beginn: "2024-01-01",
      ende: datumZuEingabe(ende),
      kuendigungsfristMonate: "1",
      verlaengerungMonate: "12",
      jahreskosten: "640,00",
    });
  }
  if (muster && !(await db.darlehen.findFirst({ where: { bank: BANK }, select: { id: true } }))) {
    await legeDarlehenAn(a, {
      wohnungId: muster.id,
      bank: BANK,
      betrag: "95.000",
      zinssatz: "1,2",
      zinsbindungBis: datumZuEingabe(plusTage(h, 180)),
      rate: "410",
      beginn: "2017-07-01",
    });
  }
  await fuehreErinnerungslaufAus({ ohneVersand: true });
}
