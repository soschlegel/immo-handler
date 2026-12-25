// Beispieldaten, Teil „kontakte“: allgemeine Handwerker und ein Versorger ohne festes Objekt und ein Dachdecker, der für zwei
// Häuser gilt (nur an einem für Mieter sichtbar). Alles erfunden. Mehrfach aufrufbar: Gibt es den ersten schon, passiert nichts.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeKontaktAn } from "@/server/dienste/kontakte";
import { setzeKontaktFreigabe } from "@/server/dienste/kontakt-objekte";
import { KENN_OBJEKT } from "./bestand";

const KENN_KONTAKT = "Blitzblank Elektrotechnik";

export async function legeKontaktBeispieleAn(a: Akteur): Promise<void> {
  if ((await db.kontakt.count({ where: { firma: KENN_KONTAKT } })) > 0) return;
  await legeKontaktAn(a, { ort: "allgemein", rolle: "HANDWERKER", firma: KENN_KONTAKT, name: "Elif Strom", gewerke: ["ELEKTRO", "HAUSGERAETE"], bevorzugt: true, telefon: "0341 5550160", mobil: "0171 5550160", email: "auftrag@blitzblank.example", anschrift: "Ampereweg 4\n04229 Leipzig", notiz: "Kommt meist innerhalb von zwei Tagen." });
  await legeKontaktAn(a, { ort: "allgemein", rolle: "HANDWERKER", firma: "Schlüssel-Notdienst Drehmoment", gewerke: ["SCHLUESSELDIENST"], telefon: "0341 5550170" });
  await legeKontaktAn(a, { ort: "allgemein", rolle: "VERSORGER", firma: "Stadtwerke Beispielstadt", bezeichnung: "Kundennummer 4711", telefon: "0341 5550180", email: "service@stadtwerke.example" });
  const objekte = await db.wohnobjekt.findMany({ where: { name: { in: [KENN_OBJEKT, "Musterstraße 5"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  if (objekte.length < 2) return;
  const dach = await legeKontaktAn(a, { wohnobjektIds: objekte.map((o) => o.id), rolle: "HANDWERKER", firma: "Dachdecker Muster", name: "Rosa Ziegler", gewerke: ["DACH"], bevorzugt: true, telefon: "0341 5550190", email: "ziegler@dach.example" });
  await setzeKontaktFreigabe(a, dach.id, objekte.find((o) => o.name === KENN_OBJEKT)!.id, { fuerMieter: "ja" });
}
