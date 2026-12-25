// Job „texterkennung“ (Paket „ocr“): erkennt den Text eines Dokuments ohne Textebene (Scan, Foto eines Briefs)
// und speichert ihn mit der Herkunft TEXTERKENNUNG. Dazu die Staffelung des Nachlaufs: `planeTexterkennung` legt
// für vorgemerkte Dokumente (Status AUSSTEHEND ohne Job) immer nur wenige Jobs an, damit andere Jobs nicht hinter
// hunderten Texterkennungen warten.

import { brauchbarerText, kuerzeMeldung } from "@/lib/texterkennung";
import { db } from "@/server/db";
import { erkenneText, OcrFehler, OcrNichtVerfuegbarFehler } from "@/server/texterkennung/erkennen";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { EndgueltigerFehler, type AbgeholterJob, type JobArt } from "../registry";
import { JOB_TEXTERKENNUNG, legeJobAn } from "../warteschlange";
import { saeubereText } from "./dokumente";

/** Höchstens so viele Versuche (ein zweiter nur bei unerwarteten Fehlern der Programme). */
export const OCR_VERSUCHE = 2;

/** So viele Texterkennungs-Jobs dürfen gleichzeitig offen sein (Staffelung des Nachlaufs). */
export const OCR_GLEICHZEITIG_OFFEN = 2;

function objektId(job: AbgeholterJob): string {
  const n = job.nutzlast as { objekt?: unknown } | null;
  if (typeof n?.objekt !== "string") throw new EndgueltigerFehler("Nutzlast ohne Objekt-Id.");
  return n.objekt;
}

export const texterkennung: JobArt = {
  async ausfuehren(job) {
    const id = objektId(job);
    const dok = await db.dokument.findUnique({ where: { id }, select: { id: true, sha256: true, mimeTyp: true, geschuetzt: true } });
    if (!dok || dok.geschuetzt) return; // inzwischen gelöscht bzw. geschützt (Paket „interessenten“)
    if (!(await dateiVorhanden(dok.sha256))) throw new EndgueltigerFehler("Die Datei fehlt in der Ablage.");
    await db.dokument.updateMany({ where: { id }, data: { ocrStatus: "LAEUFT" } });
    let ergebnis;
    try {
      ergebnis = await erkenneText(await leseAbgelegteDatei(dok.sha256), dok.mimeTyp);
    } catch (fehler) {
      if (fehler instanceof OcrNichtVerfuegbarFehler) {
        // Kein Fehler des Dokuments: vermerken, der Job ist erledigt. Ein späterer Nachlauf versucht es wieder.
        await db.dokument.updateMany({
          where: { id },
          data: { ocrStatus: "NICHT_VERFUEGBAR", ocrFehler: kuerzeMeldung(fehler.message), ocrAm: new Date() },
        });
        return;
      }
      const meldung = kuerzeMeldung(fehler instanceof Error ? fehler.message : String(fehler));
      if (fehler instanceof OcrFehler && fehler.endgueltig) throw new EndgueltigerFehler(meldung);
      if (job.versuche >= OCR_VERSUCHE) throw new EndgueltigerFehler(meldung);
      await db.dokument.updateMany({ where: { id }, data: { ocrStatus: "AUSSTEHEND", ocrFehler: meldung } });
      throw new Error(meldung);
    }
    const text = saeubereText(ergebnis.text);
    const brauchbar = brauchbarerText(text);
    await db.dokument.updateMany({
      where: { id },
      data: {
        // Kein brauchbarer Text: ein vorhandener (nahezu leerer) Auszug bleibt, wie er ist.
        ...(brauchbar ? { text, textQuelle: "TEXTERKENNUNG" as const } : {}),
        ocrStatus: "FERTIG",
        ocrSeiten: ergebnis.seiten,
        ocrSeitenGesamt: ergebnis.seitenGesamt,
        ocrFehler: ergebnis.abgebrochen === "zeitlimit" ? "Nach dem Zeitlimit des Laufs abgebrochen." : null,
        ocrAm: new Date(),
      },
    });
  },
  async endgueltigGescheitert(job, meldung) {
    await db.dokument.updateMany({
      where: { id: objektId(job), geschuetzt: false },
      data: { ocrStatus: "FEHLER", ocrFehler: kuerzeMeldung(meldung), ocrAm: new Date() },
    });
  },
};

/**
 * Legt für vorgemerkte Dokumente (AUSSTEHEND, ohne offenen Job) neue Jobs an, so dass höchstens
 * OCR_GLEICHZEITIG_OFFEN offen sind. Neueste Dokumente zuerst. Liefert die Zahl der neuen Jobs.
 */
export async function planeTexterkennung(gleichzeitig = OCR_GLEICHZEITIG_OFFEN): Promise<number> {
  const offen = await db.job.count({ where: { typ: JOB_TEXTERKENNUNG, status: { in: ["OFFEN", "LAEUFT"] } } });
  const frei = gleichzeitig - offen;
  if (frei <= 0) return 0;
  const kandidaten = await db.$queryRaw<{ id: string }[]>`
    SELECT d.id FROM "Dokument" d
    WHERE d."ocrStatus" = 'AUSSTEHEND'
      AND NOT EXISTS (
        SELECT 1 FROM "Job" j
        WHERE j.typ = ${JOB_TEXTERKENNUNG} AND j.status IN ('OFFEN', 'LAEUFT') AND j.nutzlast->>'objekt' = d.id
      )
    ORDER BY d."erstelltAm" DESC, d.id
    LIMIT ${frei}`;
  let neu = 0;
  for (const { id } of kandidaten) {
    const job = await db.$transaction((tx) => legeJobAn(tx, JOB_TEXTERKENNUNG, { objekt: id }));
    if (job.neu) neu++;
  }
  return neu;
}
