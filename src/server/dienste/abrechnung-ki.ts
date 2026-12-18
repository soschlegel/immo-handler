// KI-Vorschläge an der Abrechnung: anzeigen und nach Bestätigung übernehmen (Entwurf Abschnitt 7).

import { z } from "zod";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { kiErgebnisZuVorschlag, leseKiErgebnis, type AbrechnungsVorschlag } from "@/server/ki/vorschlag";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diese Abrechnung gibt es nicht.";

export interface KiVorschlagEintrag {
  dokumentId: string;
  titel: string;
  zusammenfassung: string | null;
  vorschlag: AbrechnungsVorschlag;
}

/** Vorschläge aus allen fertig ausgewerteten Dokumenten der Abrechnung. */
export async function kiVorschlaegeFuerAbrechnung(akteur: Akteur, abrechnungId: string): Promise<KiVorschlagEintrag[]> {
  verlangeLesen(akteur);
  const dokumente = await db.dokument.findMany({
    where: { abrechnungId, kiStatus: "FERTIG" },
    select: { id: true, titel: true, kiErgebnis: true, kiZusammenfassung: true },
    orderBy: { erstelltAm: "desc" },
  });
  const ergebnis: KiVorschlagEintrag[] = [];
  for (const d of dokumente) {
    const ki = leseKiErgebnis(d.kiErgebnis);
    if (!ki) continue;
    ergebnis.push({ dokumentId: d.id, titel: d.titel, zusammenfassung: d.kiZusammenfassung, vorschlag: kiErgebnisZuVorschlag(ki) });
  }
  return ergebnis;
}

const uebernehmenSchema = z.object({
  dokumentId: z.string({ error: "Dokument fehlt." }).trim().min(1, "Dokument fehlt.").max(50),
  postenErsetzen: z
    .union([z.boolean(), z.string()])
    .nullish()
    .transform((w) => w === true || w === "on" || w === "true" || w === "ja"),
});

/**
 * Übernimmt den KI-Vorschlag eines Dokuments der Abrechnung: Zeitraum und Beträge, die der Vorschlag
 * enthält, und – nach Bestätigung (`postenErsetzen`) – die Posten. Art und Jahr bleiben unverändert.
 */
export async function uebernimmKiVorschlag(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { dokumentId, postenErsetzen } = pruefe(uebernehmenSchema, eingabe);
  return db.$transaction(async (tx) => {
    const a = await tx.abrechnung.findUnique({ where: { id }, include: { _count: { select: { posten: true } } } });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    const dok = await tx.dokument.findUnique({ where: { id: dokumentId }, select: { abrechnungId: true, kiStatus: true, kiErgebnis: true } });
    if (!dok || dok.abrechnungId !== id) throw new NichtGefundenFehler("Dieses Dokument gehört nicht zur Abrechnung.");
    const ki = dok.kiStatus === "FERTIG" ? leseKiErgebnis(dok.kiErgebnis) : null;
    if (!ki) throw new RegelFehler("Für dieses Dokument liegt kein KI-Ergebnis vor.");
    const v = kiErgebnisZuVorschlag(ki);
    const mitPosten = v.posten.length > 0;
    if (mitPosten && a._count.posten > 0 && !postenErsetzen) {
      throw new RegelFehler(
        `Die Abrechnung hat schon ${a._count.posten} Posten. Bitte bestätigen, dass sie ersetzt werden.`,
        "postenErsetzen",
      );
    }
    const zeitraumVon = v.zeitraumVon ?? a.zeitraumVon;
    const zeitraumBis = v.zeitraumBis ?? a.zeitraumBis;
    const { count } = await tx.abrechnung.updateMany({
      where: { id, version },
      data: {
        ...(zeitraumBis.getTime() >= zeitraumVon.getTime() ? { zeitraumVon, zeitraumBis } : {}),
        gesamtCent: v.gesamtCent ?? a.gesamtCent,
        umlagefaehigCent: v.umlagefaehigCent ?? a.umlagefaehigCent,
        nichtUmlagefaehigCent: v.nichtUmlagefaehigCent ?? a.nichtUmlagefaehigCent,
        vorauszahlungenCent: v.vorauszahlungenCent ?? a.vorauszahlungenCent,
        ergebnisCent: v.ergebnisCent ?? a.ergebnisCent,
        version: { increment: 1 },
      },
    });
    await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id } }), UNBEKANNT);
    if (mitPosten) {
      await tx.abrechnungsposten.deleteMany({ where: { abrechnungId: id } });
      await tx.abrechnungsposten.createMany({
        data: v.posten.map((p, i) => ({ ...p, reihenfolge: i, abrechnungId: id })),
      });
    }
    await auditEintrag(tx, akteur, "ki_uebernehmen", "Abrechnung", id, {
      dokumentId,
      posten: mitPosten ? v.posten.length : 0,
    });
    return tx.abrechnung.findUniqueOrThrow({ where: { id } });
  });
}
