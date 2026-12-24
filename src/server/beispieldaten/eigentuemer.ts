// Beispieldaten, Teil Eigentümer (Paket „eigentuemer“): Anna allein am Lindenhof, zwei Geschwister je zur Hälfte an
// der Musterstraße. Legt nichts doppelt an (erkennt „Bernd Beispiel“). Alle Namen und Nummern sind erfunden.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { holeEigentumAmOrt, setzeEigentumsanteile } from "@/server/dienste/eigentum";
import { aendereEigentuemer, legeEigentuemerAn } from "@/server/dienste/eigentuemer";
import { aendereVermieterangaben } from "@/server/dienste/vermieterangaben";
import { KENN_OBJEKT } from "./bestand";

export async function legeBeispielEigentuemerAn(a: Akteur): Promise<void> {
  if (await db.eigentuemer.findFirst({ where: { name: "Bernd Beispiel" }, select: { id: true } })) return;
  const linden = await db.wohnobjekt.findFirstOrThrow({ where: { name: KENN_OBJEKT }, select: { id: true } });
  const muster = await db.wohnobjekt.findFirstOrThrow({ where: { name: "Musterstraße 5" }, select: { id: true } });
  const anna = await legeEigentuemerAn(a, {
    name: "Anna Beispiel",
    anschrift: "Beispielweg 1, 20095 Hamburg",
    email: "vermietung@beispiel.example",
    iban: "DE02 1203 0000 0000 2020 51",
    kontoinhaber: "Anna Beispiel",
    bank: "Beispielbank",
  });
  const bernd = await legeEigentuemerAn(a, {
    name: "Bernd Beispiel",
    anschrift: "Lindenweg 3, 04109 Leipzig",
    telefon: "0341 555 0101",
    iban: "DE89 3704 0044 0532 0130 00",
    kontoinhaber: "Bernd Beispiel",
  });
  const clara = await legeEigentuemerAn(a, { name: "Clara Beispiel", anschrift: "Am Hang 7, 01067 Dresden", email: "clara@beispiel.example" });
  const stand = async (wohnobjektId: string) => (await holeEigentumAmOrt(a, { wohnobjektId })).stand;
  await setzeEigentumsanteile(a, { wohnobjektId: linden.id }, await stand(linden.id), [{ eigentuemerId: anna.id, anteil: "100" }]);
  await setzeEigentumsanteile(a, { wohnobjektId: muster.id }, await stand(muster.id), [
    { eigentuemerId: bernd.id, anteil: "50" },
    { eigentuemerId: clara.id, anteil: "50" },
  ]);
}

// ---------------------------------------------------------------------------
// Paket „einstieg2“: jeder Beispiel-Eigentümer und die Betreiber-Angaben mit (erfundener) Bankverbindung, jedes
// Wohnobjekt im Bestand mit Eigentümer – kein Objekt dient als Gegenbeispiel (Gegenbeispiele legen die Tests und der
// Browser-Durchlauf selbst an). Mehrfach aufrufbar: ergänzt nur, was fehlt. Die IBANs haben gültige Prüfziffern und
// erkennbar erfundene Kontonummern.
// ---------------------------------------------------------------------------

/** Wem die übrigen Objekte gehören (Name des Objekts → Eigentümer). Musterstraße und Lindenhof stehen oben. */
const WEITERE_OBJEKTE: Record<string, string> = {
  "Reihenhäuser Am Anger": "Anna Beispiel",
  "Haus am Waldrand": "Anna Beispiel",
  "Haus am Sonnenhang": "Anna Beispiel",
  Kastanienhof: "Anna Beispiel",
  "Haus Birkenweg": "Clara Beispiel",
  // Clara statt Bernd: Die Beispiel-Person mit eingeschränkter Sicht (./zugang.ts) handelt für Bernd und sieht weiter nur die Musterstraße.
  "Mehrfamilienhaus Ulmenstraße": "Clara Beispiel",
};

const CLARA_BANK = { iban: "DE45 1203 0000 1234 5678 90", kontoinhaber: "Clara Beispiel", bank: "Beispielbank" };
const BETREIBER_BANK = { iban: "DE29 1001 0010 0987 6543 21", kontoinhaber: "Anna Beispiel", bank: "Beispielbank" };

export async function ergaenzeBeispielEigentum(a: Akteur): Promise<void> {
  const clara = await db.eigentuemer.findFirst({ where: { name: "Clara Beispiel" } });
  if (clara && !clara.iban) {
    await aendereEigentuemer(a, clara.id, clara.version, {
      name: clara.name,
      personenart: clara.personenart,
      anschrift: clara.anschrift,
      vertretenDurch: clara.vertretenDurch,
      email: clara.email,
      telefon: clara.telefon,
      notiz: clara.notiz,
      ...CLARA_BANK,
    });
  }
  const betreiber = await db.vermieterangaben.findFirst({ where: { wohnobjektId: null } });
  if (betreiber && !betreiber.iban) {
    await aendereVermieterangaben(a, betreiber.id, betreiber.version, {
      name: betreiber.name,
      personenart: betreiber.personenart,
      anschrift: betreiber.anschrift,
      vertretenDurch: betreiber.vertretenDurch,
      email: betreiber.email,
      telefon: betreiber.telefon,
      ...BETREIBER_BANK,
    });
  }
  for (const [objektName, eigentuemerName] of Object.entries(WEITERE_OBJEKTE)) {
    const objekt = await db.wohnobjekt.findFirst({
      where: { name: objektName, status: "BESTAND", eigentumsanteile: { none: {} }, wohnungen: { none: { eigentumsanteile: { some: {} } } } },
      select: { id: true },
    });
    const eigentuemer = await db.eigentuemer.findFirst({ where: { name: eigentuemerName }, select: { id: true } });
    if (!objekt || !eigentuemer) continue;
    const stand = (await holeEigentumAmOrt(a, { wohnobjektId: objekt.id })).stand;
    await setzeEigentumsanteile(a, { wohnobjektId: objekt.id }, stand, [{ eigentuemerId: eigentuemer.id, anteil: "100" }]);
  }
}
