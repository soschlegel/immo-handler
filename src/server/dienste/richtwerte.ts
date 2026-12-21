// Richtwert-Anpassung der Sanierungsschätzung (Paket „kauf3“): Der Betreiber (ADMIN über die Web-Sitzung) kann je
// Bauteil eine eigene Spanne in Cent je Bezugsgröße hinterlegen oder auf den mitgelieferten Wert zurücksetzen.
// Lesen ab VIEWER (die Werte zeigt auch „Zustand und Sanierung“). AuditLog „richtwert-setzen“.

import { z } from "zod";
import { BAUTEILE, BAUTEIL_KENNUNGEN, BEZUGSGROESSE_TEXT, RICHTWERTE_STAND } from "@/lib/sanierung/bauteile";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeUneingeschraenkt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefe } from "./gemeinsam";
import { euroOpt } from "./schemata";

/** Alle Bauteile mit mitgelieferter und wirksamer Spanne. */
export async function listeRichtwerte(akteur: Akteur) {
  verlangeLesen(akteur);
  const zeilen = await db.richtwertAnpassung.findMany();
  const nach = new Map(zeilen.map((z) => [z.bauteil, z]));
  return {
    stand: RICHTWERTE_STAND,
    bauteile: BAUTEILE.map((b) => {
      const a = nach.get(b.kennung);
      return {
        kennung: b.kennung,
        bezeichnung: b.bezeichnung,
        bezugsgroesse: BEZUGSGROESSE_TEXT[b.bezugsgroesse],
        lebensdauer: `${b.lebensdauerVon}–${b.lebensdauerBis} Jahre`,
        mitgeliefert: { vonCent: b.vonCent, bisCent: b.bisCent },
        anpassung: a ? { vonCent: a.vonCent, bisCent: a.bisCent, version: a.version } : null,
        hinweis: b.hinweis,
      };
    }),
  };
}

const setzenSchema = z.object({
  bauteil: z.enum(BAUTEIL_KENNUNGEN, { error: "Dieses Bauteil gibt es nicht." }),
  /** leer beide = zurücksetzen */
  von: euroOpt(),
  bis: euroOpt(),
});

/** Setzt die Spanne eines Bauteils (Euro-Texte aus dem Formular) oder setzt sie zurück (beide leer). Nur ADMIN, Web. */
export async function setzeRichtwert(akteur: Akteur, eingabe: unknown) {
  verlangeVerwalten(akteur);
  verlangeUneingeschraenkt(akteur);
  const d = pruefe(setzenSchema, eingabe);
  if ((d.von === null) !== (d.bis === null)) throw new EingabeFehler({ bis: "Bitte beide Werte angeben oder beide leeren (zurücksetzen)." });
  if (d.von !== null && d.bis !== null && d.von > d.bis) throw new EingabeFehler({ bis: "„Bis“ muss mindestens so groß wie „von“ sein." });
  if (d.bis !== null && d.bis > 1_000_000_000) throw new EingabeFehler({ bis: "Höchstens 10 Mio. € je Bezugsgröße." });
  return db.$transaction(async (tx) => {
    if (d.von === null || d.bis === null) {
      const alt = await tx.richtwertAnpassung.findUnique({ where: { bauteil: d.bauteil } });
      if (alt) {
        await tx.richtwertAnpassung.delete({ where: { bauteil: d.bauteil } });
        await auditEintrag(tx, akteur, "richtwert-setzen", "RichtwertAnpassung", alt.id, { bauteil: d.bauteil, zurueckgesetzt: true });
      }
      return { bauteil: d.bauteil, angepasst: false };
    }
    const z = await tx.richtwertAnpassung.upsert({
      where: { bauteil: d.bauteil },
      create: { bauteil: d.bauteil, vonCent: d.von, bisCent: d.bis },
      update: { vonCent: d.von, bisCent: d.bis, version: { increment: 1 } },
    });
    await auditEintrag(tx, akteur, "richtwert-setzen", "RichtwertAnpassung", z.id, { bauteil: d.bauteil, vonCent: d.von, bisCent: d.bis });
    return { bauteil: d.bauteil, angepasst: true };
  });
}
