// Ablage der Dokumente (Paket „pflege3“: aus dokumente.ts gelöst): Sperre je Datei-Hash und Aufräumen einer Datei,
// auf die nichts mehr verweist. Kein Akteur: Rechte prüfen die aufrufenden Dienste.
//
// Das Mieter-Image löscht nie selbst: Es sieht nicht alle Tabellen, die auf eine Datei verweisen können (src/server/mieter-rolle/), und
// hielte eine noch gebrauchte Datei für frei. Es gibt den Hash an den Worker weiter (Job „datei-aufraeumen“), der hier alles prüft.

import { db, type Tx } from "@/server/db";
import { istMieterImage } from "@/lib/mieter-image";
import { JOB_DATEI_AUFRAEUMEN, legeJobAn } from "@/server/jobs/warteschlange";
import { entferneAbgelegteDatei } from "@/server/speicher";

/** Sperrt einen Hash bis Transaktionsende, damit Ablegen und Aufräumen derselben Datei nicht kollidieren. */
export async function sperreDatei(tx: Tx, hash: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`datei:${hash}`}))`;
}

/**
 * Entfernt die abgelegte Datei, wenn niemand mehr auf den Hash verweist – weder ein Dokument noch ein Eintrag
 * im Eingang (`EingangsDatei`) noch ein Foto (Übergabeprotokoll, Schaden), eine Unterlage oder ein Schreiben eines Interessenten, eine Unterschrift eines Protokolls oder das Unterschriftsbild eines Eigentümers. Uploads
 * aus dem Mieter-Image, die noch nicht übernommen sind (`imEingang`), brauchen die Datei hier nicht: Die Übernahme legt sie unter derselben
 * Sperre ab. Liefert true, wenn die Datei entfernt wurde.
 */
export async function raeumeDateiAuf(hash: string): Promise<boolean> {
  if (istMieterImage()) {
    await db.$transaction((tx) => legeJobAn(tx, JOB_DATEI_AUFRAEUMEN, { objekt: hash }));
    return false;
  }
  return db.$transaction(async (tx) => {
    await sperreDatei(tx, hash);
    const dokumente = await tx.dokument.count({ where: { sha256: hash } });
    const eingang = await tx.eingangsDatei.count({ where: { sha256: hash } });
    const fotos = (await tx.protokollFoto.count({ where: { sha256: hash } })) + (await tx.schadenFoto.count({ where: { sha256: hash, imEingang: false } }));
    const unterlagen = await tx.interessentUnterlage.count({ where: { sha256: hash, imEingang: false } });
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
