// Nachweise eines Interessenten durch die Verwaltung (Paket „nachweis“): Der Vermieter hat den Bescheid der Kostenübernahme oft selbst, auf
// Papier oder per E-Mail. Nur ab EDITOR in der Web-Oberfläche; REST, MCP und Worker laden diese Datei nicht (Wächter
// src/server/interessenten/wege.test.ts). Prüfung, Ablage und Schutz wie beim Link (interessenten/ablage.ts); `linkId` bleibt leer, daran
// erkennt die App, wer hochgeladen hat. Ansehen: interessenten-loeschen.ts (`ladeNachweis`).
//
// Hochladen geht nur für die Kostenübernahme und solange der Vorgang offen ist: Einkommen und Bonität legt die Person selbst vor. Stand noch
// nicht fest, dass eine öffentliche Stelle zahlen soll, trägt das Hochladen es ein (Paket „wegweiser“) – erst ab „will anmieten“, wie der
// Schalter unter „Bearbeiten“ (Orientierungshilfe der DSK). Mehr löst es nicht aus. Entfernen geht für jeden Nachweis; der Schalter bleibt.
//
// Nutzt sharp (über interessenten/ablage.ts): nicht aus Dateien importieren, die der Worker lädt.

import { BESCHEID_ZU_FRUEH } from "@/lib/interessenten/amt";
import { istBeendet, phaseErlaubt } from "@/lib/interessenten/regeln";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { legeUnterlageAn } from "@/server/interessenten/ablage";
import { zahltAmt } from "@/server/interessenten/laden";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { raeumeDateiAuf } from "./dokument-ablage";
import { verlangeInteressent } from "./interessenten";

export const MELDUNG_BEENDET = "Der Vorgang ist beendet. Einen Bescheid können Sie nur bei einem offenen Interessenten hochladen.";
const UNBEKANNT_NACHWEIS = "Diesen Nachweis gibt es nicht mehr.";

/** Rechte und Stand; läuft vor dem Lesen der Datei und unter der Sperre noch einmal. Liefert, ob „öffentliche Stelle zahlt“ schon feststeht. */
async function pruefeZiel(tx: Tx, akteur: Akteur, id: string): Promise<boolean> {
  const x = await verlangeInteressent(tx, akteur, id);
  if (istBeendet(x.stand)) throw new RegelFehler(MELDUNG_BEENDET);
  const amt = await zahltAmt(tx, id, x.stand);
  if (!amt && !phaseErlaubt("ANMIETUNG", x.stand)) throw new RegelFehler(BESCHEID_ZU_FRUEH);
  return amt;
}

const sperre = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${id} FOR UPDATE`;

/** Lädt den Bescheid der Kostenübernahme hoch (PDF oder Foto) und trägt dabei ein, dass eine öffentliche Stelle die Miete zahlen soll. */
export async function ladeKostenuebernahmeHoch(akteur: Akteur, id: string, quellen: readonly DateiQuelle[]): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await db.$transaction((tx) => pruefeZiel(tx, akteur, id));
  await legeUnterlageAn({ interessentId: id, linkId: null, art: "KOSTENUEBERNAHME" }, quellen, {
    pruefe: async (tx) => {
      await sperre(tx, id);
      if (await pruefeZiel(tx, akteur, id)) return;
      // Neue Version: Ein offenes „Bearbeiten“ mit dem alten Schalter meldet dann einen Konflikt, statt ihn zurückzusetzen.
      await tx.interessent.update({ where: { id }, data: { amtZahlt: true, version: { increment: 1 } } });
      await auditEintrag(tx, akteur, "aendern", "Interessent", id, { felder: ["amtZahlt"] });
    },
    danach: (tx) => auditEintrag(tx, akteur, "nachweis-hochladen", "Interessent", id, { art: "KOSTENUEBERNAHME" }),
  });
}

/** Entfernt einen Nachweis samt Datei, gleich wer ihn hochgeladen hat. */
export async function entferneInteressentNachweis(akteur: Akteur, id: string, nachweisId: string): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const hash = await db.$transaction(async (tx) => {
    await sperre(tx, id);
    await verlangeInteressent(tx, akteur, id);
    const u = await tx.interessentUnterlage.findFirst({ where: { id: nachweisId, interessentId: id }, select: { id: true, art: true, sha256: true } });
    if (!u) throw new NichtGefundenFehler(UNBEKANNT_NACHWEIS);
    await tx.interessentUnterlage.delete({ where: { id: u.id } });
    await auditEintrag(tx, akteur, "nachweis-loeschen", "Interessent", id, { art: u.art });
    return u.sha256;
  });
  await raeumeDateiAuf(hash);
}
