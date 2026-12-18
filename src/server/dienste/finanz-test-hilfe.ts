// Hilfen für Datenbank-Tests der Finanzen. Nur in *.test.ts verwenden.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { mieterEingabe } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

/** Wohnobjekt mit zwei Wohnungen; an Wohnung A ein Mietverhältnis. */
export async function finanzBestand(a: Akteur) {
  const objekt = await legeWohnobjektAn(a, { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" });
  const wohnungA = await legeWohnungAn(a, objekt.id, { bezeichnung: "WE 1" });
  const wohnungB = await legeWohnungAn(a, objekt.id, { bezeichnung: "WE 2" });
  const mvA = await legeMietverhaeltnisAn(a, wohnungA.id, { beginn: "2020-01-01", kaltmiete: "850", mieter: mieterEingabe });
  return { objekt, wohnungA, wohnungB, mvA };
}

/** Dokument direkt in der Datenbank (ohne Datei), für Beleg-Tests. */
export async function testDokument(ort: { wohnobjektId?: string; wohnungId?: string; mietverhaeltnisId?: string }, titel = "Beleg") {
  return db.dokument.create({
    data: { titel, kategorie: "RECHNUNG", dateiname: "beleg.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "0".repeat(64), ...ort },
  });
}
