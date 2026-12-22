// Beispieldaten, Teil Mietkonto (Paket „mietkonto“): Mietverlauf und Mietkonten mit realistischem Bild.
// - Erika Mustermann (Lindenhof WE 1): zwei Stufen (830 € ab Mietbeginn, 850 € ab 1. Januar – Mietspiegel), Konto
//   geführt ab dem 1. Januar des Vorjahrs, Vorauszahlungen nachgetragen, Nachzahlung der Abrechnung 2024 bezahlt →
//   ausgeglichen; Mietkonto für die Mieterin sichtbar (Mieterbereich).
// - Aylin Demir (WE 2): Konto geführt ab vor drei Monaten, zwei Monate bezahlt, die letzten beiden offen → Rückstand.
// - Lena Probst (WE 3): seit Einzug pünktlich, im Vormonat nur eine Teilzahlung → Rest rückständig.
// - Peter und Sabine Schmidt (Musterhaus): Konto geführt ab 1. Januar, alles bezahlt → ausgeglichen.
// - Familie Probe (Haus am Waldrand) und der Stellplatz: alles bezahlt; beendete Mietverhältnisse als Altbestand
//   „Konto geführt ab“ nach dem Auszug.
// Mehrfach aufrufbar: Gibt es die Stufe mit der Kennung schon, passiert nichts.

import { datumZuEingabe, heute } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { setzeAbrechnungsVersand } from "@/server/dienste/abrechnung-versand";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { setzeKontoAb, setzeMietkontoFuerMieter } from "@/server/dienste/mietkonto-altbestand";
import { erfasseMietzahlung } from "@/server/dienste/mietkonto-schreiben";
import { aendereMietstufe, legeMietstufeAn } from "@/server/dienste/mietstufen";

const KENN = "Erhöhung auf die ortsübliche Vergleichsmiete (Mietspiegel), Zustimmung liegt vor.";

/** Erster Tag des Monats `versatz` Monate vor (negativ) bzw. nach dem heutigen. */
function monat(versatz: number, tag = 1): Date {
  const h = heute();
  return new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + versatz, tag));
}
const tag = (d: Date) => datumZuEingabe(d);

async function mvVon(name: string) {
  return db.mietverhaeltnis.findFirst({ where: { mieter: { some: { name } } }, orderBy: { beginn: "desc" }, select: { id: true, version: true, beginn: true, ende: true, wohnungId: true } });
}

async function version(id: string) {
  return (await db.mietverhaeltnis.findUniqueOrThrow({ where: { id }, select: { version: true } })).version;
}

/** Mietzahlungen am 2. jedes Monats von `von` bis `bis` (je einschließlich, Monatserste). */
async function zahleMonatlich(a: Akteur, mvId: string, betrag: string, von: Date, bis: Date) {
  for (let d = von; d.getTime() <= bis.getTime(); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    await erfasseMietzahlung(a, mvId, { datum: tag(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 2))), betrag });
  }
}

export async function legeMietkontoBeispieleAn(a: Akteur) {
  if (await db.mietstufe.findFirst({ where: { notiz: KENN }, select: { id: true } })) return;
  const jahr = heute().getUTCFullYear();

  // Erika: Mietverlauf, Altbestand, Vorauszahlungen und Abrechnungsergebnis
  const erika = await mvVon("Erika Mustermann");
  if (erika) {
    const erste = await db.mietstufe.findFirstOrThrow({ where: { mietverhaeltnisId: erika.id }, orderBy: { gueltigAb: "asc" } });
    await aendereMietstufe(a, erste.id, erste.version, { gueltigAb: tag(erste.gueltigAb), kaltmiete: "830", nebenkostenVorauszahlung: "180", grund: "VEREINBARUNG" });
    await legeMietstufeAn(a, erika.id, { gueltigAb: `${jahr}-01-01`, kaltmiete: "850", nebenkostenVorauszahlung: "180", grund: "MIETSPIEGEL", notiz: KENN });
    await setzeKontoAb(a, erika.id, await version(erika.id), { kontoAb: `${jahr - 1}-01-01` });
    for (let d = new Date(Date.UTC(jahr - 1, 0, 3)); d.getTime() <= heute().getTime(); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 3))) {
      await legeBuchungAn(a, {
        wohnungId: erika.wohnungId,
        mietverhaeltnisId: erika.id,
        art: "EINNAHME",
        kategorie: "NEBENKOSTEN_VORAUSZAHLUNG",
        betrag: "180",
        datum: tag(d),
        beschreibung: `Vorauszahlung ${tag(d).slice(0, 7)}`,
      });
    }
    const nk = await db.abrechnung.findFirst({ where: { mietverhaeltnisId: erika.id, art: "NEBENKOSTEN", status: "VERSENDET" }, select: { id: true, version: true, ergebnisCent: true } });
    if (nk?.ergebnisCent && nk.ergebnisCent > 0) {
      await setzeAbrechnungsVersand(a, nk.id, nk.version, { versendetAm: `${jahr - 1}-06-16` });
      await legeBuchungAn(a, {
        wohnungId: erika.wohnungId,
        mietverhaeltnisId: erika.id,
        art: "EINNAHME",
        kategorie: "NEBENKOSTEN_ABRECHNUNG",
        betrag: `${Math.floor(nk.ergebnisCent / 100)},${String(nk.ergebnisCent % 100).padStart(2, "0")}`,
        datum: `${jahr - 1}-07-10`,
        beschreibung: "Nachzahlung Nebenkostenabrechnung 2024",
      });
    }
    await setzeMietkontoFuerMieter(a, erika.id, await version(erika.id), true);
  }

  // Aylin: Rückstand der letzten beiden Monate
  const aylin = await mvVon("Aylin Demir");
  if (aylin) {
    await setzeKontoAb(a, aylin.id, aylin.version, { kontoAb: tag(monat(-3)) });
    await zahleMonatlich(a, aylin.id, "1.250", monat(-3), monat(-2));
  }

  // Lena: seit Einzug pünktlich, im Vormonat nur teilweise
  const lena = await mvVon("Lena Probst");
  if (lena) {
    await zahleMonatlich(a, lena.id, "770", lena.beginn, monat(-2));
    await erfasseMietzahlung(a, lena.id, { datum: tag(monat(-1, 4)), betrag: "500", beschreibung: "Teilzahlung" });
    await erfasseMietzahlung(a, lena.id, { datum: tag(monat(0, 2)), betrag: "770" });
  }

  // Schmidt: Konto geführt ab 1. Januar, alles bezahlt
  const schmidt = await mvVon("Peter Schmidt");
  if (schmidt) {
    await setzeKontoAb(a, schmidt.id, schmidt.version, { kontoAb: `${jahr}-01-01` });
    await zahleMonatlich(a, schmidt.id, "660", new Date(Date.UTC(jahr, 0, 1)), monat(0));
  }

  // Familie Probe (Haus): Januar-Miete ist schon gebucht; Vorauszahlung Januar und die übrigen Monate
  const probe = await mvVon("Jonas Probe");
  if (probe) {
    await setzeKontoAb(a, probe.id, probe.version, { kontoAb: `${jahr}-01-01` });
    await legeBuchungAn(a, { wohnungId: probe.wohnungId, mietverhaeltnisId: probe.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "260", datum: `${jahr}-01-03`, beschreibung: `Vorauszahlung ${jahr}-01` });
    if (heute().getUTCMonth() > 0) await zahleMonatlich(a, probe.id, "1.910", new Date(Date.UTC(jahr, 1, 1)), monat(0));
  }

  // Stellplatz: ab Mietbeginn alles bezahlt (ohne „Konto geführt ab“)
  const paul = await mvVon("Paul Platzhalter");
  if (paul) await zahleMonatlich(a, paul.id, "65", paul.beginn, monat(0));

  // Beendete Mietverhältnisse: Altbestand, nach dem Auszug nichts mehr offen
  for (const name of ["Jonas Beispiel", "Lea Beispiel"]) {
    const mv = await mvVon(name);
    if (mv?.ende) await setzeKontoAb(a, mv.id, mv.version, { kontoAb: tag(new Date(Date.UTC(mv.ende.getUTCFullYear(), mv.ende.getUTCMonth() + 1, 1))) });
  }
}
