// Vorauszahlungen der Nebenkostenabrechnung (Paket „nebenkosten“): Soll, gezahlt oder eigener Betrag, Personenzahl,
// und die neue Vorauszahlung als Mietstufe (§ 560 Abs. 4 BGB). Rechte wie beim Ändern der Abrechnung.

import { z } from "zod";
import { formatiereDatum } from "@/lib/datum";
import { VORAUSZAHLUNG_GRUNDLAGEN } from "@/lib/nebenkosten/ergebnis";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { legeStufeInTx } from "./mietstufen";
import { datumPflicht, euroOpt, ganzzahlOpt } from "./schemata";
import { MELDUNG_NUR_NEBENKOSTEN, pruefeBearbeitbar, nimmVersion, rechneErgebnisNeu, UNBEKANNT } from "./nebenkosten-gemeinsam";
import { holeNebenkostenStand } from "./nebenkosten-stand";

// ---------------------------------------------------------------------------------------------------------------
// Vorauszahlungen und Personen
// ---------------------------------------------------------------------------------------------------------------

export const vorauszahlungenSchema = z.object({
  grundlage: z.enum(VORAUSZAHLUNG_GRUNDLAGEN, { error: "Bitte wählen, wogegen abgerechnet wird." }),
  betrag: euroOpt(),
  personen: ganzzahlOpt(1, 99, "Bitte eine Personenzahl von 1 bis 99 angeben."),
});

/** Wählt Soll, gezahlt oder einen eigenen Betrag (Regel 1 in `ergebnis.ts`) und die Personenzahl; Ergebnis neu. */
export async function setzeNebenkostenVorauszahlungen(akteur: Akteur, abrechnungId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(vorauszahlungenSchema, eingabe);
  if (d.grundlage === "EIGEN" && d.betrag === null) throw new EingabeFehler({ betrag: "Bitte den Betrag angeben." });
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const a = await tx.abrechnung.findUnique({ where: { id: abrechnungId }, select: { art: true, status: true, mietverhaeltnisId: true } });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeBearbeitbar(a);
    const { count } = await tx.abrechnung.updateMany({
      where: { id: abrechnungId, version },
      data: {
        vorauszahlungGrundlage: d.grundlage,
        personen: d.personen,
        ...(d.grundlage === "EIGEN" ? { vorauszahlungenCent: d.betrag } : {}),
        version: { increment: 1 },
      },
    });
    await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id: abrechnungId } }), UNBEKANNT);
    await rechneErgebnisNeu(tx, abrechnungId);
    const neu = await tx.abrechnung.findUniqueOrThrow({ where: { id: abrechnungId } });
    await auditEintrag(tx, akteur, "vorauszahlungen", "Abrechnung", abrechnungId, {
      grundlage: d.grundlage,
      vorauszahlungenCent: neu.vorauszahlungenCent,
      personen: d.personen,
    });
    return neu;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Neue Vorauszahlung als Mietstufe
// ---------------------------------------------------------------------------------------------------------------

export const neueVorauszahlungSchema = z.object({
  gueltigAb: datumPflicht("Bitte angeben, ab wann die neue Vorauszahlung gilt."),
  /** leer = Vorschlag */
  betrag: euroOpt(),
});

/**
 * Legt aus dem Vorschlag (oder einem eingegebenen Betrag) eine Mietstufe „Betriebskosten“ ab dem gewählten Tag an;
 * die Kaltmiete bleibt die an diesem Tag gültige. Nur einmal je Abrechnung (solange die Stufe besteht).
 */
export async function uebernimmNeueVorauszahlung(akteur: Akteur, abrechnungId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(neueVorauszahlungSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  const stand = await holeNebenkostenStand(akteur, abrechnungId);
  // Paket „schreiben“: kein Vorschlag und keine neue Vorauszahlung für ein beendetes Mietverhältnis.
  if (stand.vorschlagEntfaellt) throw new RegelFehler(stand.vorschlagEntfaellt);
  const betrag = d.betrag ?? stand.neueVorauszahlung?.monatCent ?? null;
  if (betrag === null) throw new EingabeFehler({ betrag: "Es gibt keinen Vorschlag; bitte den Betrag angeben." });
  return db.$transaction(async (tx) => {
    const a = await tx.abrechnung.findUnique({
      where: { id: abrechnungId },
      select: { art: true, mietverhaeltnisId: true, vorauszahlungStufeId: true, zeitraumBis: true },
    });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    if (a.art !== "NEBENKOSTEN" || !a.mietverhaeltnisId) throw new RegelFehler(MELDUNG_NUR_NEBENKOSTEN);
    if (a.vorauszahlungStufeId && (await tx.mietstufe.count({ where: { id: a.vorauszahlungStufeId } })) > 0) {
      throw new RegelFehler("Aus dieser Abrechnung ist schon eine neue Vorauszahlung angelegt. Bitte die Stufe am Mietverhältnis ändern.");
    }
    if (d.gueltigAb.getTime() <= a.zeitraumBis.getTime()) throw new EingabeFehler({ gueltigAb: "Die neue Vorauszahlung gilt erst nach dem Abrechnungszeitraum." });
    await nimmVersion(tx, abrechnungId, version);
    const stufen = await tx.mietstufe.findMany({ where: { mietverhaeltnisId: a.mietverhaeltnisId } });
    const gueltig = stufeAm(stufen, d.gueltigAb);
    if (!gueltig) throw new RegelFehler("An diesem Tag gilt keine Miete.");
    const stufe = await legeStufeInTx(tx, akteur, a.mietverhaeltnisId, {
      gueltigAb: d.gueltigAb,
      kaltmiete: gueltig.kaltmieteCent,
      nebenkostenVorauszahlung: betrag,
      grund: "BETRIEBSKOSTEN",
      notiz: `Neue Vorauszahlung nach der Nebenkostenabrechnung ${stand.abrechnung.jahr} (§ 560 Abs. 4 BGB)`,
    });
    await tx.abrechnung.update({ where: { id: abrechnungId }, data: { vorauszahlungStufeId: stufe.id } });
    await auditEintrag(tx, akteur, "neue_vorauszahlung", "Abrechnung", abrechnungId, {
      mietstufeId: stufe.id,
      gueltigAb: formatiereDatum(d.gueltigAb),
      nebenkostenVorauszahlungCent: betrag,
    });
    return stufe;
  });
}

