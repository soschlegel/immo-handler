// Beispieldaten, Teil Eigentümer (Paket „eigentuemer“): Anna allein am Lindenhof, zwei Geschwister je zur Hälfte an
// der Musterstraße. Legt nichts doppelt an (erkennt „Bernd Beispiel“). Alle Namen und Nummern sind erfunden.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { holeEigentumAmOrt, setzeEigentumsanteile } from "@/server/dienste/eigentum";
import { legeEigentuemerAn } from "@/server/dienste/eigentuemer";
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
