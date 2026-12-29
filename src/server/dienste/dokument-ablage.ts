// Ablage der Dokumente (Paket „pflege3“: aus dokumente.ts gelöst): Sperre je Datei-Hash und Aufräumen einer Datei,
// auf die nichts mehr verweist. Kein Akteur: Rechte prüfen die aufrufenden Dienste.
//
// Der Eingang der Mieter löscht nie selbst: Er sieht nicht alle Tabellen, die auf eine Datei verweisen können (src/server/mieter-rolle/), und
// hielte eine noch gebrauchte Datei für frei. Er gibt den Hash an den Worker weiter (Job „datei-aufraeumen“), der hier alles prüft.

import { db, type Tx } from "@/server/db";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { JOB_DATEI_AUFRAEUMEN, legeJobAn } from "@/server/jobs/warteschlange";
import { entferneAbgelegteDatei } from "@/server/speicher";

/** Sperrt einen Hash bis Transaktionsende, damit Ablegen und Aufräumen derselben Datei nicht kollidieren. */
export async function sperreDatei(tx: Tx, hash: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`datei:${hash}`}))`;
}

/**
 * Entfernt die abgelegte Datei, wenn niemand mehr auf den Hash verweist – weder ein Dokument noch ein Eintrag
 * im Eingang noch ein Foto (Übergabeprotokoll, Schaden), eine Unterlage oder ein Schreiben eines Interessenten, eine Unterschrift eines Protokolls oder das Unterschriftsbild eines Eigentümers. Liefert true, wenn die Datei entfernt wurde.
 */
export async function raeumeDateiAuf(hash: string): Promise<boolean> {
  if (istEingangFuerMieter()) {
    await db.$transaction((tx) => legeJobAn(tx, JOB_DATEI_AUFRAEUMEN, { objekt: hash }));
    return false;
  }
  return db.$transaction(async (tx) => {
    await sperreDatei(tx, hash);
    const dokumente = await tx.dokument.count({ where: { sha256: hash } });
    const eingang = await tx.eingangsDatei.count({ where: { sha256: hash } });
    const fotos = (await tx.protokollFoto.count({ where: { sha256: hash } })) + (await tx.schadenFoto.count({ where: { sha256: hash } }));
    const unterlagen = await tx.interessentUnterlage.count({ where: { sha256: hash } });
    const schreiben = await tx.interessentSchreiben.count({ where: { sha256: hash } });
    const unterschriften = await tx.uebergabeprotokoll.count({
      where: { OR: [{ unterschriftVermieterSha: hash }, { unterschriftMieterSha: hash }] },
    });
    const unterschriftsbilder = await tx.unterschriftsbild.count({ where: { sha256: hash } });
    if (dokumente + eingang + fotos + unterlagen + schreiben + unterschriften + unterschriftsbilder > 0) return false;
    await entferneAbgelegteDatei(hash);
    return true;
  });
}
