// „Bewusst ohne Abschreibung“ an einer Einheit (Paket „hinweise“): unterdrückt im Steuer-Report den Hinweis
// „keine Abschreibung erfasst“ (`src/lib/steuer/pruefen.ts`, Regel 2), z. B. für einen Stellplatz ohne Gebäudeanteil.
//
// Regeln:
// 1. Rechte wie beim Ändern der Einheit (Sicht: eingeschränkte Personen nur in ihren Objekten), `baseVersion` der
//    Einheit, AuditLog in derselben Transaktion (nur Feldnamen und der Haken, kein Grund).
// 2. Eigene kleine Dienstfunktion statt `aendereWohnung`: Report und Abschnitt „Abschreibung (Gebäude)“ schicken nur
//    diese zwei Felder. `aendereWohnung` ändert ohnehin nur übergebene Felder (REST/MCP `update_wohnung`); beide
//    prüfen über `pruefeOhneAbschreibung`.
// 3. Setzen geht nicht, solange an der Einheit oder ihrem Objekt eine Abschreibungsreihe hängt (sie gilt dann ja).
//    Paket „steuer2“: Gemeint sind hier und in Regel 4 nur Gebäude-Reihen; bewegliche Wirtschaftsgüter stören nicht.
//    Ohne Haken entfällt der Grund.
// 4. Wird eine Abschreibungsreihe angelegt, setzt `legeAbschreibungAn` den Haken zurück: an der Einheit bzw. – bei
//    einer Reihe am Objekt, die für alle Einheiten gilt – an allen Einheiten des Objekts (je ein AuditLog-Eintrag).

import { z } from "zod";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, undBereich, verlangeOrt, wohnungBedingung } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import type { FinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { jaNeinOpt, optText } from "./schemata";

const UNBEKANNT = "Diese Einheit gibt es nicht.";
export const MELDUNG_REIHE_VORHANDEN =
  "An dieser Einheit oder ihrem Objekt ist eine Abschreibungsreihe erfasst – „Bewusst ohne Abschreibung“ ist dann nicht möglich.";

const ohneAbschreibungSchema = z.object({
  ohneAbschreibung: jaNeinOpt().refine((w) => w !== undefined, "Bitte ja oder nein angeben."),
  ohneAbschreibungGrund: optText(200),
});

/** Regel 3: Werte für Prisma; `undefined` = Feld nicht übergeben (bleibt). */
export async function pruefeOhneAbschreibung(
  tx: Tx,
  wohnungId: string,
  daten: { ohneAbschreibung?: boolean; ohneAbschreibungGrund?: string | null },
): Promise<{ ohneAbschreibung?: boolean; ohneAbschreibungGrund?: string | null }> {
  if (daten.ohneAbschreibung === undefined) return daten.ohneAbschreibungGrund === undefined ? {} : { ohneAbschreibungGrund: daten.ohneAbschreibungGrund };
  if (!daten.ohneAbschreibung) return { ohneAbschreibung: false, ohneAbschreibungGrund: null };
  const w = await tx.wohnung.findUnique({ where: { id: wohnungId }, select: { wohnobjektId: true } });
  if (!w) throw new NichtGefundenFehler(UNBEKANNT);
  const reihen = await tx.abschreibung.count({ where: { art: "GEBAEUDE", OR: [{ wohnungId }, { wohnobjektId: w.wohnobjektId }] } });
  if (reihen > 0) throw new RegelFehler(MELDUNG_REIHE_VORHANDEN);
  return { ohneAbschreibung: true, ...(daten.ohneAbschreibungGrund !== undefined ? { ohneAbschreibungGrund: daten.ohneAbschreibungGrund } : {}) };
}

/**
 * Stand am Ort für den Abschnitt „Abschreibung (Gebäude)“: an der Einheit ihre Version und – falls gesetzt – der
 * Vermerk; am Objekt die Einheiten mit Haken (Hinweis beim Anlegen einer Reihe am Objekt).
 */
export async function ohneAbschreibungStand(akteur: Akteur, ort: FinanzOrt) {
  verlangeLesen(akteur);
  if (ort.art === "wohnung") {
    await verlangeOrt(akteur, { wohnungId: ort.id }, "lesen", UNBEKANNT);
    const w = await db.wohnung.findUnique({ where: { id: ort.id }, select: { id: true, bezeichnung: true, ohneAbschreibung: true, ohneAbschreibungGrund: true, version: true } });
    if (!w) throw new NichtGefundenFehler(UNBEKANNT);
    return { version: w.version as number | null, gesetzt: w.ohneAbschreibung ? [{ id: w.id, bezeichnung: w.bezeichnung, grund: w.ohneAbschreibungGrund }] : [] };
  }
  await verlangeOrt(akteur, { wohnobjektId: ort.id }, "lesen", "Dieses Wohnobjekt gibt es nicht.");
  const liste = await db.wohnung.findMany({
    where: undBereich({ wohnobjektId: ort.id, ohneAbschreibung: true }, wohnungBedingung(await ladeSicht(akteur))),
    select: { id: true, bezeichnung: true, ohneAbschreibungGrund: true },
    orderBy: [{ bezeichnung: "asc" }, { id: "asc" }],
  });
  return { version: null, gesetzt: liste.map((w) => ({ id: w.id, bezeichnung: w.bezeichnung, grund: w.ohneAbschreibungGrund })) };
}

/** Setzt oder entfernt „Bewusst ohne Abschreibung“ (Felder `ohneAbschreibung` ja/nein, `ohneAbschreibungGrund`). */
export async function setzeOhneAbschreibung(akteur: Akteur, wohnungId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const roh = pruefe(ohneAbschreibungSchema, eingabe);
  await verlangeOrt(akteur, { wohnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const daten = await pruefeOhneAbschreibung(tx, wohnungId, roh);
    const { count } = await tx.wohnung.updateMany({ where: { id: wohnungId, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.wohnung.findUnique({ where: { id: wohnungId } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Wohnung", wohnungId, { felder: Object.keys(daten), ohneAbschreibung: daten.ohneAbschreibung });
    return tx.wohnung.findUniqueOrThrow({ where: { id: wohnungId }, select: { id: true, ohneAbschreibung: true, ohneAbschreibungGrund: true, version: true } });
  });
}

/** Regel 4: in der Transaktion von `legeAbschreibungAn`; liefert die Zahl der zurückgesetzten Einheiten. */
export async function setzeOhneAbschreibungZurueck(tx: Tx, akteur: Akteur, ort: FinanzOrt): Promise<number> {
  const betroffen = await tx.wohnung.findMany({
    where: { ...(ort.art === "wohnung" ? { id: ort.id } : { wohnobjektId: ort.id }), ohneAbschreibung: true },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  for (const w of betroffen) {
    await tx.wohnung.update({ where: { id: w.id }, data: { ohneAbschreibung: false, ohneAbschreibungGrund: null, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "aendern", "Wohnung", w.id, { felder: ["ohneAbschreibung", "ohneAbschreibungGrund"], ohneAbschreibung: false, anlass: "Abschreibung angelegt" });
  }
  return betroffen.length;
}
