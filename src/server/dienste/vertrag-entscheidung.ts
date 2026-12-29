// Entscheidungen zum Kündigungstermin eines Vertrags (Paket „weiterlaufen“): „Soll weiterlaufen“ (dauerhaft) und „Diesmal nicht kündigen“ (nur zum
// geltenden Kündigungstermin) mit einem Klick, beide umkehrbar. Was daraus folgt, steht in `vertragsStand` (src/lib/vertraege.ts). Rechte wie beim
// Bearbeiten des Vertrags; geändert wird nur die Angabe in der App, nichts geht nach außen.

import { datumZuEingabe, heute as heuteBerechnen } from "@/lib/datum";
import { terminFehler, vertragsStand } from "@/lib/vertraege";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { darfAmOrt, ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { fuehreVertragsHinweisNachInTx } from "@/server/erinnerungen/vertrag-entscheidung";
import { vertragEntscheidungSchema } from "./aufgaben-schemata";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diesen Vertrag gibt es nicht.";
const ANGABEN = { id: true, version: true, name: true, wohnobjektId: true, wohnungId: true, ende: true, kuendigungsfristMonate: true, verlaengerungMonate: true, sollWeiterlaufen: true, nichtKuendigenTermin: true } as const;

/** Ändert genau eine der beiden Entscheidungen: `sollWeiterlaufen` (ja/nein) oder `nichtKuendigenTermin` (Tag des geltenden Termins; leer = aufheben). */
export async function setzeVertragsEntscheidung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(vertragEntscheidungSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.vertrag.findUnique({ where: { id }, select: ANGABEN });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
    const { count } = await tx.vertrag.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.vertrag.findUnique({ where: { id } }), UNBEKANNT);
    // Erst nach der Versionsprüfung: Hat jemand die Laufzeit geändert, ist das die Ursache und nicht der Termin.
    const falsch = terminFehler(alt, daten.nichtKuendigenTermin, heuteBerechnen());
    if (falsch) throw new EingabeFehler({ nichtKuendigenTermin: falsch }, falsch);
    const neu = await tx.vertrag.findUniqueOrThrow({ where: { id } });
    await fuehreVertragsHinweisNachInTx(tx, id, alt, neu);
    await auditEintrag(
      tx,
      akteur,
      "aendern",
      "Vertrag",
      id,
      daten.sollWeiterlaufen !== undefined
        ? { felder: ["sollWeiterlaufen"], sollWeiterlaufen: neu.sollWeiterlaufen }
        : { felder: ["nichtKuendigenTermin"], nichtKuendigenTermin: datumZuEingabe(neu.nichtKuendigenTermin) || null },
    );
    return neu;
  });
}

/** Vertrag, zu dem sich an Ort und Stelle „Diesmal nicht kündigen“ wählen lässt. */
export interface EntscheidbarerVertrag {
  id: string;
  version: number;
  name: string;
  /** geltender Kündigungstermin, JJJJ-MM-TT */
  termin: string;
}

/** Von den genannten Verträgen die mit offenem Kündigungstermin, die die Person bearbeiten darf (für die Knöpfe an Hinweisen). */
export async function entscheidbareVertraege(akteur: Akteur, ids: readonly string[]): Promise<Map<string, EntscheidbarerVertrag>> {
  verlangeLesen(akteur);
  const aus = new Map<string, EntscheidbarerVertrag>();
  if (ids.length === 0 || !darfSchreiben(akteur)) return aus;
  const heute = heuteBerechnen();
  const liste = await db.vertrag.findMany({ where: undBereich({ id: { in: [...ids] } }, objektOderWohnungBedingung(await ladeSicht(akteur))), select: ANGABEN });
  for (const v of liste) {
    const { handeln, kuendigungBis } = vertragsStand(v, heute);
    if (handeln && (await darfAmOrt(akteur, v, "aendern"))) aus.set(v.id, { id: v.id, version: v.version, name: v.name, termin: datumZuEingabe(kuendigungBis) });
  }
  return aus;
}
