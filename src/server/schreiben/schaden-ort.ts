// Ort eines Schadens für Schreiben und E-Mails an den Handwerker (aus dienste/schaeden-schreiben.ts gelöst, Paket „mailversand“). Rechte prüft
// der Aufrufer.

import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { db } from "@/server/db";
import { betreiberAngaben, eigentumDesObjekts, vermieterAus, vermieterDerEinheit } from "@/server/eigentum/wirksam";

/** Vermieter, Name und Anschrift des Orts (Einheit mit eigener Anschrift, sonst Objekt). */
export async function schadenOrtDaten(x: { wohnobjektId: string | null; wohnungId: string | null }) {
  if (x.wohnungId) {
    const w = await db.wohnung.findUniqueOrThrow({
      where: { id: x.wohnungId },
      select: { bezeichnung: true, anschriftStrasse: true, anschriftZusatz: true, wohnobjekt: { select: { name: true, strasse: true, plz: true, ort: true } } },
    });
    return { ortName: `${w.wohnobjekt.name} · ${w.bezeichnung}`, anschrift: mietsacheAnschrift(w, w.wohnobjekt), vermieter: (await vermieterDerEinheit(db, x.wohnungId)).vermieter };
  }
  const id = x.wohnobjektId!;
  const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id }, select: { name: true, strasse: true, plz: true, ort: true } });
  const { anteile } = await eigentumDesObjekts(db, id);
  return { ortName: o.name, anschrift: { strasse: o.strasse, plz: o.plz, ort: o.ort }, vermieter: vermieterAus(anteile, anteile.length > 0 ? null : await betreiberAngaben(db)).vermieter };
}
