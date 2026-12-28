// Nachweise eines Interessenten durch die Verwaltung (Paket „nachweis“): Der Vermieter hat den Bescheid der Kostenübernahme oft selbst, auf
// Papier oder per E-Mail. Nur ab EDITOR in der Web-Oberfläche; REST, MCP und Worker laden diese Datei nicht (Wächter
// src/server/interessenten/wege.test.ts). Prüfung, Ablage und Schutz wie beim Link (interessenten/ablage.ts); `linkId` bleibt leer, daran
// erkennt die App, wer hochgeladen hat. Ansehen: interessenten-loeschen.ts (`ladeNachweis`).
//
// Hochladen geht nur für die Kostenübernahme, solange eine öffentliche Stelle zahlt und der Vorgang offen ist: Einkommen und Bonität legt
// die Person selbst vor. Entfernen geht für jeden Nachweis.
//
// Nutzt sharp (über interessenten/ablage.ts): nicht aus Dateien importieren, die der Worker lädt.

import { istBeendet } from "@/lib/interessenten/regeln";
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
export const MELDUNG_KEIN_AMT = "Bei diesem Interessenten ist nicht eingetragen, dass eine öffentliche Stelle die Miete zahlt. Bitte zuerst unter „Bearbeiten“ eintragen.";
const UNBEKANNT_NACHWEIS = "Diesen Nachweis gibt es nicht mehr.";

/** Rechte und Stand; läuft vor dem Lesen der Datei und unter der Sperre noch einmal. */
async function pruefeZiel(tx: Tx, akteur: Akteur, id: string) {
  const x = await verlangeInteressent(tx, akteur, id);
  if (istBeendet(x.stand)) throw new RegelFehler(MELDUNG_BEENDET);
  if (!(await zahltAmt(tx, id, x.stand))) throw new RegelFehler(MELDUNG_KEIN_AMT);
}

const sperre = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${id} FOR UPDATE`;

/** Lädt den Bescheid der Kostenübernahme hoch (PDF oder Foto). */
export async function ladeKostenuebernahmeHoch(akteur: Akteur, id: string, quellen: readonly DateiQuelle[]): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await db.$transaction((tx) => pruefeZiel(tx, akteur, id));
  await legeUnterlageAn({ interessentId: id, linkId: null, art: "KOSTENUEBERNAHME" }, quellen, {
    pruefe: async (tx) => {
      await sperre(tx, id);
      await pruefeZiel(tx, akteur, id);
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
