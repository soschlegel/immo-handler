// Beispieldaten, Teil Kaution und Mahnwesen (Paket „kaution“):
// - Erika Mustermann (Lindenhof WE 1): Kaution 2.550 € auf einem Kautionskonto, in drei Raten vollständig eingegangen,
//   Zinsgutschriften der Vorjahre.
// - Lena Probst (WE 3): Kaution 1.920 €, zwei von drei Raten eingegangen → Hinweis „nicht vollständig“.
// - Jonas Beispiel (WE 3, beendet am 30.06.2024): Kaution 1.680 €, abgerechnet mit Einbehalt für die Nachzahlung der
//   Betriebskosten und Rückzahlung des Rests → zurückgezahlt (Schreiben als Dokument).
// - Aylin Demir (WE 2, Rückstand der letzten beiden Monate): Zahlungserinnerung und Mahnung im Verlauf, die Mahnung als
//   per Post versendet vermerkt.
// - Stromzähler der WE 1: ein Stand mit Foto der Ablesung.
// Mehrfach aufrufbar: Gibt es die Kaution mit der Kennung schon, passiert nichts.

import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import { RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeKautionsbewegungAn, setzeKautionsangaben } from "@/server/dienste/kaution";
import { rechneKautionAb } from "@/server/dienste/kaution-abrechnung";
import { erstelleMahnschreiben, vermerkeVersand } from "@/server/dienste/mahnwesen";
import { legeZaehlerstandMitFotoAn } from "@/server/dienste/zaehlerstand-foto";
import { raumBild } from "./expose";

const KENN = "Beispiel: Mietkautionskonto bei der Hamburger Sparkasse";

async function mvVon(name: string) {
  return db.mietverhaeltnis.findFirst({ where: { mieter: { some: { name } } }, orderBy: { beginn: "desc" }, select: { id: true, beginn: true, ende: true, kautionCent: true } });
}

/** Platzhalter-Foto der Ablesung (einfaches PNG wie die Raumfotos des Exposés). */
const zaehlerBild = () => raumBild([210, 210, 205], [120, 120, 118], 640, 480);

export async function legeKautionsBeispieleAn(a: Akteur) {
  if (await db.kaution.findFirst({ where: { notiz: KENN }, select: { id: true } })) return;
  const h = heute();

  // Erika: drei Raten, vollständig, Zinsen
  const erika = await mvVon("Erika Mustermann");
  if (erika) {
    await setzeKautionsangaben(a, erika.id, "0", { anlage: "KAUTIONSKONTO", bank: "Hamburger Sparkasse", konto: "Mietkautionskonto 1234 5678 90", notiz: KENN });
    await legeKautionsbewegungAn(a, erika.id, { art: "EINZAHLUNG", datum: "2022-04-01", betrag: "850", text: "1. Rate" });
    await legeKautionsbewegungAn(a, erika.id, { art: "EINZAHLUNG", datum: "2022-05-04", betrag: "850", text: "2. Rate" });
    await legeKautionsbewegungAn(a, erika.id, { art: "EINZAHLUNG", datum: "2022-06-03", betrag: "850", text: "3. Rate" });
    for (const [jahr, zins] of [[2023, "6,38"], [2024, "12,80"], [2025, "10,24"]] as const) {
      await legeKautionsbewegungAn(a, erika.id, { art: "ZINSEN", datum: `${jahr}-12-31`, betrag: zins, text: `Zinsen ${jahr}` });
    }
  }

  // Lena: zwei von drei Raten
  const lena = await mvVon("Lena Probst");
  if (lena) {
    await setzeKautionsangaben(a, lena.id, "0", { anlage: "KAUTIONSKONTO", bank: "Hamburger Sparkasse", konto: "Mietkautionskonto 9876 5432 10" });
    await legeKautionsbewegungAn(a, lena.id, { art: "EINZAHLUNG", datum: "2025-01-02", betrag: "640", text: "1. Rate" });
    await legeKautionsbewegungAn(a, lena.id, { art: "EINZAHLUNG", datum: "2025-02-04", betrag: "640", text: "2. Rate" });
  }

  // Jonas: beendet, abgerechnet mit Einbehalt für die Nachzahlung, Rest zurückgezahlt. Die Kaution stand im
  // Altbestand nicht am Mietverhältnis; hier direkt gesetzt (nur Beispieldaten).
  const jonas = await mvVon("Jonas Beispiel");
  if (jonas?.ende) {
    if (!jonas.kautionCent) await db.mietverhaeltnis.update({ where: { id: jonas.id }, data: { kautionCent: 168000 } });
    await setzeKautionsangaben(a, jonas.id, "0", { anlage: "KAUTIONSKONTO", bank: "Hamburger Sparkasse", konto: "Mietkautionskonto 5555 1111 22" });
    for (const [datum, text] of [["2018-01-02", "1. Rate"], ["2018-02-05", "2. Rate"], ["2018-03-05", "3. Rate"]] as const) {
      await legeKautionsbewegungAn(a, jonas.id, { art: "EINZAHLUNG", datum, betrag: "560", text });
    }
    await rechneKautionAb(a, jonas.id, {
      datum: "2024-08-15",
      zinsen: "41,17",
      zinsenDatum: "2024-07-31",
      einbehalte: [{ grund: "NEBENKOSTEN", betrag: "184,60", text: "Betriebskostenabrechnung 2023", buchungAnlegen: "nein" }],
      mieterKonto: "DE02 1203 0000 0000 2020 51",
      rueckzahlungAm: "2024-08-20",
      rueckzahlungErfassen: "ja",
    });
  }

  // Aylin: Zahlungserinnerung und Mahnung
  const aylin = await mvVon("Aylin Demir");
  if (aylin) {
    try {
      await erstelleMahnschreiben(a, aylin.id, { art: "ERINNERUNG", datum: datumZuEingabe(plusTage(h, -16)) });
      const mahnung = await erstelleMahnschreiben(a, aylin.id, { art: "MAHNUNG", datum: datumZuEingabe(plusTage(h, -3)) });
      const m = await db.mahnschreiben.findUniqueOrThrow({ where: { id: mahnung.id }, select: { version: true } });
      await vermerkeVersand(a, mahnung.id, String(m.version), { versendetAm: datumZuEingabe(plusTage(h, -3)), versandWeg: "POST" });
    } catch (fehler) {
      // Ohne Rückstand (anderer Stand der Beispieldaten) gibt es kein Schreiben.
      if (!(fehler instanceof RegelFehler)) throw fehler;
    }
  }

  // Stromzähler der WE 1: Stand mit Foto
  const strom = await db.zaehler.findFirst({ where: { nummer: "1ESY1160123456" }, select: { id: true } });
  if (strom) {
    const letzter = await db.zaehlerstand.findFirst({ where: { zaehlerId: strom.id }, orderBy: { datum: "desc" }, select: { stand: true } });
    const stand = String(Math.round(Number(letzter?.stand ?? 14530) + 2412)).replace(".", ",");
    await legeZaehlerstandMitFotoAn(a, strom.id, { datum: datumZuEingabe(plusTage(h, -2)), stand, quelle: "ABLESUNG", notiz: "Zwischenablesung mit Foto" }, { name: "zaehler-strom.png", inhalt: zaehlerBild() });
  }
}
