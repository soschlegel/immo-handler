// Versand und Fälligkeit einer Nebenkostenabrechnung (Paket „mietkonto“): Ab „versendet“ steht das Ergebnis im
// Mietkonto (Nachzahlung als Forderung, Guthaben als Gutschrift), fällig 30 Tage nach dem Versand oder zum
// eingetragenen Tag. Rechte wie beim Ändern der Abrechnung; mit baseVersion und AuditLog.

import { z } from "zod";
import { formatiereDatum } from "@/lib/datum";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumOpt, datumPflicht } from "./schemata";

const UNBEKANNT = "Diese Abrechnung gibt es nicht.";

export const versandSchema = z.object({
  versendetAm: datumPflicht("Bitte das Versanddatum angeben."),
  /** leer = Versand + 30 Tage */
  ergebnisFaelligAm: datumOpt(),
});

export async function setzeAbrechnungsVersand(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(versandSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId: id }, "aendern", UNBEKANNT);
  if (d.ergebnisFaelligAm && d.ergebnisFaelligAm.getTime() < d.versendetAm.getTime()) {
    throw new EingabeFehler({ ergebnisFaelligAm: "Fällig frühestens am Tag des Versands." });
  }
  return db.$transaction(async (tx) => {
    const alt = await tx.abrechnung.findUnique({ where: { id }, select: { art: true, status: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    if (alt.art !== "NEBENKOSTEN" || (alt.status !== "VERSENDET" && alt.status !== "ERLEDIGT")) {
      throw new RegelFehler("Versand und Fälligkeit gibt es nur bei versendeten Nebenkostenabrechnungen.");
    }
    const { count } = await tx.abrechnung.updateMany({
      where: { id, version },
      data: { versendetAm: d.versendetAm, ergebnisFaelligAm: d.ergebnisFaelligAm, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "versand", "Abrechnung", id, {
      versendetAm: formatiereDatum(d.versendetAm),
      ergebnisFaelligAm: d.ergebnisFaelligAm ? formatiereDatum(d.ergebnisFaelligAm) : null,
    });
    return tx.abrechnung.findUniqueOrThrow({ where: { id } });
  });
}
