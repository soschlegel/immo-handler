// Kopfzeile je Wohnung (Paket „kopfzeile“): steht über allen Seiten, die zu genau einer Einheit gehören (`[id]/layout.tsx`, Liste in
// src/lib/einheit-leiste.ts). Das Layout lädt gleichzeitig mit der Seite; ohne Recht oder Treffer bleibt die Leiste weg, und die Seite meldet 404.

import { ansichtVon } from "@/lib/ansicht/bereiche";
import { heute } from "@/lib/datum";
import { baueEinheitLeiste, type LeistenSeite } from "@/lib/einheit-leiste";
import { akteurFuerSeite } from "@/server/access/akteur";
import { ZugriffsFehler } from "@/server/access/fehler";
import { holeEinheitLeiste } from "@/server/dienste/einheit-leiste";
import { EinheitLeisteAnzeige } from "./einheit-leiste-anzeige";

export async function EinheitLeiste({ seite, id }: { seite: LeistenSeite; id: string }) {
  const akteur = await akteurFuerSeite();
  const angaben = await holeEinheitLeiste(akteur, seite, id).catch((fehler) => {
    if (fehler instanceof ZugriffsFehler) return null;
    throw fehler;
  });
  return angaben && <EinheitLeisteAnzeige daten={baueEinheitLeiste(angaben, ansichtVon(akteur), heute())} />;
}
