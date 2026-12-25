// „Aus Exposé anlegen“ (Paket „kauf2“): neuer Kaufkandidat im Status „Zu prüfen“ mit vorläufigen Angaben, das Exposé
// als Dokument der Kategorie Verkaufs-Exposé daran – aus einer hochgeladenen Datei oder einem Eintrag im Eingang
// (so funktionieren „hochladen“, „vom Handy teilen“ und „Assistent lädt über MCP hoch“ ohne neuen Weg). Ausgelesen wird
// danach auf Knopfdruck („Exposé auslesen“). Rechte wie beim Anlegen eines Kandidaten und eines Dokuments; der Eingang
// nur mit eigenem Eintrag. Scheitert das Ablegen des Dokuments, wird der eben angelegte, leere Kandidat wieder entfernt.

import { z } from "zod";
import { VORLAEUFIG } from "@/lib/kaufrechner/expose-uebernahme";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { vergesseSicht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefeDatei } from "@/server/speicher";
import { legeDokumentAn, type HochgeladeneDatei } from "./dokumente";
import { holeEingang } from "./eingang";
import { ordneEingangZu } from "./eingang-zuordnen";
import { pruefe } from "./gemeinsam";
import { legeKandidatAn } from "./kaufkandidaten";

const schema = z.object({
  eingangId: z.string().trim().max(50).nullish().transform((s) => s || null),
  eigentuemerId: z.string().max(50).nullish(),
});

/** Legt Kandidat + Dokument an; liefert die Ids für die Weiterleitung zum Auslesen. */
export async function legeKandidatAusExposeAn(akteur: Akteur, eingabe: unknown, datei: HochgeladeneDatei | null, zuschnitt: HochgeladeneDatei | null = null) {
  verlangeSchreiben(akteur);
  const d = pruefe(schema, eingabe);
  const mitDatei = !!datei && datei.inhalt.length > 0;
  if (!mitDatei && !d.eingangId) throw new EingabeFehler({ datei: "Bitte eine Datei wählen oder einen Eintrag aus dem Eingang." });
  if (mitDatei) {
    const geprueft = pruefeDatei(datei.inhalt, datei.name);
    if (!geprueft.ok) throw new EingabeFehler({ datei: geprueft.meldung });
  } else {
    await holeEingang(akteur, d.eingangId!); // eigener Eintrag, sonst 404 – vor dem Anlegen
  }
  const k = await legeKandidatAn(akteur, { ...VORLAEUFIG, eigentuemerId: d.eigentuemerId ?? undefined });
  const wohnobjektId = k.wohnobjekt.id;
  const metadaten = { kategorie: "KAUFEXPOSE", wohnobjektId, titel: "Exposé" };
  try {
    const dok = mitDatei
      ? await legeDokumentAn(akteur, metadaten, datei, { herkunft: "aus-expose" })
      : await ordneEingangZu(akteur, d.eingangId!, metadaten, zuschnitt);
    return { wohnobjektId, dokumentId: dok.id };
  } catch (fehler) {
    await entferneLeerenKandidaten(akteur, k.wohnobjekt.id, k.wohnung.id);
    throw fehler;
  }
}

async function entferneLeerenKandidaten(akteur: Akteur, wohnobjektId: string, wohnungId: string) {
  await db.$transaction(async (tx) => {
    await tx.szenario.deleteMany({ where: { wohnobjektId } });
    await tx.eigentumsanteil.deleteMany({ where: { OR: [{ wohnobjektId }, { wohnungId }] } });
    await tx.wohnung.deleteMany({ where: { id: wohnungId } });
    await tx.wohnobjekt.deleteMany({ where: { id: wohnobjektId } });
    await auditEintrag(tx, akteur, "loeschen", "Wohnobjekt", wohnobjektId, { grund: "Exposé konnte nicht abgelegt werden" });
  });
  vergesseSicht(akteur);
}
