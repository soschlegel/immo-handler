// Geplante Zuführung zur Erhaltungsrücklage laut Wirtschaftsplan je Einheit und Jahr (Paket „steuer“): vorläufiger
// Wert für den Steuer-Report, solange die Hausgeld-Abrechnung des Jahres keine Zuführung nennt. Nur über die
// Web-Sitzung (Feld im Steuer-Report); Lesen ab VIEWER, Setzen ab EDITOR mit Recht „ändern“ an der Einheit. Ein leerer
// Betrag löscht den Eintrag. Mit `baseVersion` (leer beim ersten Setzen), AuditLog in derselben Transaktion.

import {
  KonfliktFehler,
  NichtGefundenFehler,
  VerbotenFehler,
} from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { istDoppelt, pruefe, pruefeVersion } from "./gemeinsam";
import { ruecklagenplanSchema } from "./steuer-schemata";

const EINHEIT_FEHLT = "Diese Einheit gibt es nicht.";

/** Setzt, ändert oder (leerer Betrag) löscht den Eintrag; `baseVersion` leer = es gab noch keinen. */
export async function setzeRuecklagenplan(
  akteur: Akteur,
  wohnungId: string,
  baseVersion: unknown,
  eingabe: unknown,
) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung")
    throw new VerbotenFehler(
      "Die geplante Zuführung lässt sich nur in der Web-Oberfläche setzen.",
    );
  const d = pruefe(ruecklagenplanSchema, eingabe);
  const version =
    baseVersion === undefined || baseVersion === null || baseVersion === ""
      ? null
      : pruefeVersion(baseVersion);
  await verlangeOrt(akteur, { wohnungId }, "aendern", EINHEIT_FEHLT);
  try {
    return await db.$transaction(async (tx) => {
      const w = await tx.wohnung.findUnique({
        where: { id: wohnungId },
        select: { id: true },
      });
      if (!w) throw new NichtGefundenFehler(EINHEIT_FEHLT);
      const alt = await tx.ruecklagenplan.findUnique({
        where: { wohnungId_jahr: { wohnungId, jahr: d.jahr } },
      });
      if (
        (alt === null) !== (version === null) ||
        (alt && alt.version !== version)
      )
        throw new KonfliktFehler();
      if (d.betrag === null) {
        if (alt) {
          await tx.ruecklagenplan.delete({ where: { id: alt.id } });
          await auditEintrag(tx, akteur, "loeschen", "Ruecklagenplan", alt.id, {
            wohnungId,
            jahr: d.jahr,
          });
        }
        return null;
      }
      const neu = alt
        ? await tx.ruecklagenplan.update({
            where: { id: alt.id },
            data: {
              zufuehrungCent: d.betrag,
              notiz: d.notiz,
              version: { increment: 1 },
            },
          })
        : await tx.ruecklagenplan.create({
            data: {
              wohnungId,
              jahr: d.jahr,
              zufuehrungCent: d.betrag,
              notiz: d.notiz,
            },
          });
      await auditEintrag(
        tx,
        akteur,
        alt ? "aendern" : "anlegen",
        "Ruecklagenplan",
        neu.id,
        { wohnungId, jahr: d.jahr, zufuehrungCent: d.betrag },
      );
      return neu;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new KonfliktFehler();
    throw fehler;
  }
}
