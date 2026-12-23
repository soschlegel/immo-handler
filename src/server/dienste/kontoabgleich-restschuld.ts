// Darlehensrate ohne Buchung erledigen (Paket „konto2“): Sind Zinsen bzw. Tilgung des Jahres schon erfasst (z. B. als
// Jahresbetrag laut Jahreskontoauszug), lässt sich ein offener Umsatz einer Darlehensrate erledigen, indem nur die
// Restschuld auf den Saldo laut Verwendungszweck nachgeführt wird (nie durch eine ältere Zeile). Gebucht wird nichts;
// der Umsatz gilt als verknüpft ohne Buchung. Rechte wie Buchungen (ab EDITOR, auch per Schreib-Key), nur eigene Umsätze.

import type { Prisma } from "@/generated/prisma/client";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { fuehreRestschuldNachInTx } from "@/server/kontoabgleich/buchen";
import { gekuerzterVorschlag } from "@/server/kontoabgleich/speichern";
import { MELDUNG_ERLEDIGT, UMSATZ_UNBEKANNT } from "./kontoabgleich-pruefliste";

export const MELDUNG_KEIN_SALDO = "Diese Zeile nennt keinen Saldo des Darlehens – bitte verknüpfen oder „Nicht buchen“.";

export async function fuehreRestschuldOhneBuchungNach(akteur: Akteur, id: string): Promise<{ hinweise: string[] }> {
  verlangeSchreiben(akteur);
  const u = await db.kontoumsatz.findFirst({ where: { id, nutzerId: akteur.nutzer.id } });
  if (!u) throw new NichtGefundenFehler(UMSATZ_UNBEKANNT);
  if (u.status !== "OFFEN") throw new RegelFehler(MELDUNG_ERLEDIGT);
  const v = u.vorschlag as unknown as Vorschlag | null;
  if (v?.art !== "DARLEHEN" || !v.ziel.darlehenId) throw new RegelFehler("Nur bei einer Darlehensrate mit gewähltem Darlehen.");
  if (v.ziel.saldoCent === undefined) throw new RegelFehler(MELDUNG_KEIN_SALDO);
  const darlehenId = v.ziel.darlehenId;
  return db.$transaction(async (tx) => {
    const { count } = await tx.kontoumsatz.updateMany({ where: { id, status: "OFFEN" }, data: { status: "VERKNUEPFT", erledigtAm: new Date() } });
    if (count !== 1) throw new RegelFehler(MELDUNG_ERLEDIGT);
    const herkunft = { herkunft: "kontoabgleich", importId: u.importId };
    const r = await fuehreRestschuldNachInTx(tx, akteur, darlehenId, v.ziel.saldoCent, u.datum, herkunft);
    // Paket „konto3“: gesetzte Restschuld mit vorherigem Stand (für das Zurücknehmen)
    const vorschlag = gekuerzterVorschlag({ ...v, ziel: { ...v.ziel, restschuld: r.gesetzt ?? "unveraendert" } });
    await tx.kontoumsatz.update({
      where: { id },
      data: { gegenseite: null, verwendungszweck: null, ibanHash: null, ibanMaske: null, gegenseiteHash: null, buchungIds: [], vorschlag: vorschlag as unknown as Prisma.InputJsonObject },
    });
    await auditEintrag(tx, akteur, "restschuld", "Kontoumsatz", id, herkunft);
    return { hinweise: r.hinweis ? [r.hinweis] : [] };
  });
}
