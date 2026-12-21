// Beispieldaten, Teil Belege (Paket „belege“): Rechnungen als Beleg an Buchungen, ein Bescheid, ein Foto einer
// Quittung, eine Rechnung vom Dezember, bezahlt im Januar (Abflussprinzip), ein Zahlungsnachweis als Textdatei ohne
// Belegdatum (im Sammel-PDF „nicht enthalten, siehe ZIP“) und Mieten des Vorjahres – damit die Jahresmappe für
// zwei Jahre etwas zeigt. Eigenes Kennzeichen, damit eine Datenbank mit älteren Beispieldaten diesen Teil nachträglich
// bekommt. Alle Namen und Beträge sind erfunden.
//
// Teil „sichten“ (eigenes Kennzeichen): Nachzahlung bzw. Guthaben der Hausgeldabrechnung 2025 von WE 1, bezahlt im
// März 2026 mit dem Abrechnungsdokument als Beleg, und eine Rechnung ohne erfasste Zahlung – damit die Sichten
// „steuerlich“ und „angefallen“ sich in der Mappe sichtbar unterscheiden.

import { readFile } from "node:fs/promises";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { beispielPdf } from "./pdf";

/** Titel eines Dokuments, an dem man erkennt, dass dieser Teil schon angelegt ist. */
export const KENN_BELEGE = "Rechnung Heizungswartung";

/** Titel eines Dokuments, an dem man erkennt, dass der Teil „sichten“ schon angelegt ist. */
export const KENN_SICHTEN = "Rechnung Malerarbeiten Treppenhaus";

async function legeSichtenAn(a: Akteur, jahr: number) {
  if (await db.dokument.findFirst({ where: { titel: KENN_SICHTEN }, select: { id: true } })) return;
  const we1 = await db.wohnung.findFirst({ where: { bezeichnung: "WE 1", wohnobjekt: { name: "Lindenhof" } }, select: { id: true, wohnobjektId: true } });
  if (!we1) return;
  // Zahlung zur Hausgeldabrechnung 2025 (Beleg: das Abrechnungsdokument), nur wenn es noch keine gibt
  const hausgeld = await db.abrechnung.findFirst({
    where: { wohnungId: we1.id, art: "HAUSGELD", jahr: 2025 },
    select: { ergebnisCent: true, dokumente: { where: { abrechnungsRolle: "HAUSGELDABRECHNUNG" }, select: { id: true, buchungen: { select: { id: true } } }, take: 1 } },
  });
  const dok = hausgeld?.dokumente[0];
  if (hausgeld?.ergebnisCent && dok && dok.buchungen.length === 0) {
    const nachzahlung = hausgeld.ergebnisCent > 0;
    const betrag = (Math.abs(hausgeld.ergebnisCent) / 100).toFixed(2).replace(".", ",");
    await legeBuchungAn(a, {
      wohnungId: we1.id,
      art: nachzahlung ? "AUSGABE" : "EINNAHME",
      kategorie: nachzahlung ? "HAUSGELD" : "SONSTIGE",
      betrag,
      datum: "2026-03-16",
      beschreibung: `${nachzahlung ? "Nachzahlung" : "Guthaben"} Hausgeldabrechnung 2025`,
      dokumentId: dok.id,
    });
  }
  // Rechnung ohne erfasste Zahlung (laufendes Jahr)
  await legeDokumentAn(
    a,
    { wohnobjektId: we1.wohnobjektId, kategorie: "RECHNUNG", titel: KENN_SICHTEN, datum: `${jahr}-10-08` },
    {
      name: "rechnung-maler.pdf",
      inhalt: await beispielPdf("Malerbetrieb Kraus (Beispiel)", "Rechnung Nr. 431 – Treppenhaus Lindenhof", ["Anstrich Treppenhaus: 1.180,00 EUR", "Arbeitslohn: 860,00 EUR", "Zahlbar bis 30 Tage nach Erhalt"]),
    },
  );
}

export async function legeBelegeAn(a: Akteur, jahr: number) {
  await legeSichtenAn(a, jahr);
  if (await db.dokument.findFirst({ where: { titel: KENN_BELEGE }, select: { id: true } })) return;
  const we1 = await db.wohnung.findFirst({ where: { bezeichnung: "WE 1", wohnobjekt: { name: "Lindenhof" } }, select: { id: true, wohnobjektId: true } });
  if (!we1) return;
  const mv = await db.mietverhaeltnis.findFirst({ where: { wohnungId: we1.id, ende: null }, select: { id: true } });
  const vorjahr = jahr - 1;
  const pdf = async (name: string, absender: string, titel: string, zeilen: string[]) => ({ name, inhalt: await beispielPdf(absender, titel, zeilen) });

  // Vorjahr: Mieten, Wartung mit Rechnung, Bescheid, Quittung als Foto
  if (mv) {
    for (let m = 1; m <= 12; m++) {
      const monat = `${vorjahr}-${String(m).padStart(2, "0")}`;
      await legeBuchungAn(a, { wohnungId: we1.id, mietverhaeltnisId: mv.id, art: "EINNAHME", kategorie: "MIETE", betrag: "830", datum: `${monat}-03`, beschreibung: `Miete ${monat}` });
    }
  }
  const wartung = await legeDokumentAn(
    a,
    { wohnungId: we1.id, kategorie: "RECHNUNG", titel: KENN_BELEGE, datum: `${vorjahr}-11-20` },
    await pdf("rechnung-heizungswartung.pdf", "Wärmetechnik Hansen (Beispiel)", `Rechnung Nr. 2211 – Wartung Gastherme WE 1`, [
      "Wartung und Reinigung der Gastherme: 145,00 EUR",
      "Arbeitslohn darin: 96,00 EUR",
      "Gesamtbetrag: 172,55 EUR (inkl. USt)",
    ]),
  );
  await legeBuchungAn(a, { wohnungId: we1.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "172,55", datum: `${vorjahr}-12-02`, beschreibung: "Wartung Gastherme", dokumentId: wartung.id });
  await legeDokumentAn(
    a,
    { wohnungId: we1.id, kategorie: "KORRESPONDENZ", titel: `Grundsteuerbescheid ${vorjahr}`, datum: `${vorjahr}-02-10` },
    await pdf("grundsteuerbescheid.pdf", "Finanzamt (Beispiel)", `Grundsteuerbescheid ${vorjahr}`, ["Aktenzeichen 22/123/45678", "Jahresbetrag: 312,40 EUR"]),
  );
  const quittung = await legeDokumentAn(
    a,
    { wohnungId: we1.id, kategorie: "RECHNUNG", titel: "Quittung Schlüsseldienst", datum: `${vorjahr}-09-14` },
    { name: "quittung-schluesseldienst.jpg", inhalt: await readFile(new URL("./scan-beispiel.jpg", import.meta.url)) },
  );
  await legeBuchungAn(a, { wohnungId: we1.id, art: "AUSGABE", kategorie: "SONSTIGE", betrag: "89", datum: `${vorjahr}-09-14`, beschreibung: "Schlüsseldienst Haustür", dokumentId: quittung.id });

  // Rechnung vom Dezember, bezahlt im Januar: steht in der Mappe des laufenden Jahres
  const dachrinne = await legeDokumentAn(
    a,
    { wohnobjektId: we1.wohnobjektId, kategorie: "RECHNUNG", titel: "Rechnung Dachrinnenreinigung", datum: `${vorjahr}-12-18` },
    await pdf("rechnung-dachrinne.pdf", "Dachdeckerei Möller (Beispiel)", "Rechnung Nr. 88 – Dachrinnenreinigung Lindenhof", ["Reinigung der Dachrinnen: 410,00 EUR", "Arbeitslohn: 410,00 EUR"]),
  );
  await legeBuchungAn(a, { wohnobjektId: we1.wohnobjektId, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "410", datum: `${jahr}-01-12`, beschreibung: "Dachrinnenreinigung (Rechnung vom Dezember)", dokumentId: dachrinne.id });

  // Laufendes Jahr: Handwerkerrechnung als Beleg, Zahlungsnachweis als Textdatei ohne Belegdatum
  const armatur = await legeDokumentAn(
    a,
    { wohnungId: we1.id, kategorie: "RECHNUNG", titel: "Rechnung Badarmatur", datum: `${jahr}-05-06` },
    await pdf("rechnung-badarmatur.pdf", "Sanitär Petersen (Beispiel)", "Rechnung Nr. 5150 – Austausch Badarmatur WE 1", ["Material: 129,00 EUR", "Arbeitslohn: 98,00 EUR", "Gesamt: 227,00 EUR"]),
  );
  await legeBuchungAn(a, { wohnungId: we1.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "227", datum: `${jahr}-05-20`, beschreibung: "Austausch Badarmatur", dokumentId: armatur.id });
  await legeDokumentAn(a, { wohnungId: we1.id, kategorie: "SONSTIGES", titel: "Zahlungsnachweis Grundsteuer" }, {
    name: "zahlungsnachweis-grundsteuer.txt",
    inhalt: new TextEncoder().encode(`Überweisung Grundsteuer ${jahr}, 1. Rate: 78,10 EUR an die Stadtkasse (Beispiel).\n`),
  });
}
