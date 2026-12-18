// Job-Arten rund um Dokumente: Text auslesen und KI-Auswertung. Laufen im Worker (Systemkontext);
// das Auslösen selbst prüfen und protokollieren die Dienste.

import { extractText } from "unpdf";
import { db } from "@/server/db";
import { kiAufruf } from "@/server/ki/aufruf";
import { leseKiErgebnis } from "@/server/ki/vorschlag";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { EndgueltigerFehler, type AbgeholterJob, type JobArt } from "../registry";

/** Höchstlänge des gespeicherten Texts (Zeichen). */
const MAX_TEXT = 1_000_000;

function objektId(job: AbgeholterJob): string {
  const n = job.nutzlast as { objekt?: unknown } | null;
  if (typeof n?.objekt !== "string") throw new EndgueltigerFehler("Nutzlast ohne Objekt-Id.");
  return n.objekt;
}

async function ladeDokument(id: string) {
  const dok = await db.dokument.findUnique({ where: { id }, select: { id: true, sha256: true, mimeTyp: true } });
  if (!dok) return null;
  if (!(await dateiVorhanden(dok.sha256))) throw new EndgueltigerFehler("Die Datei fehlt in der Ablage.");
  return { ...dok, inhalt: await leseAbgelegteDatei(dok.sha256) };
}

/** Text säubern: NUL-Zeichen (in Postgres nicht erlaubt) entfernen, Leerzeilen zusammenfassen, kürzen. */
export function saeubereText(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT);
}

export async function leseTextAus(inhalt: Buffer, mimeTyp: string): Promise<string> {
  if (mimeTyp === "text/plain") return saeubereText(inhalt.toString("utf8"));
  if (mimeTyp === "application/pdf") {
    try {
      const { text } = await extractText(new Uint8Array(inhalt), { mergePages: true });
      return saeubereText(text);
    } catch (fehler) {
      throw new EndgueltigerFehler(`PDF konnte nicht gelesen werden: ${fehler instanceof Error ? fehler.message : fehler}`);
    }
  }
  return "";
}

export const textAuslesen: JobArt = {
  async ausfuehren(job) {
    const dok = await ladeDokument(objektId(job));
    if (!dok) return; // inzwischen gelöscht
    const text = await leseTextAus(dok.inhalt, dok.mimeTyp);
    await db.dokument.update({ where: { id: dok.id }, data: { text: text || null } });
  },
};

export const kiAuswertung: JobArt = {
  async ausfuehren(job) {
    const dok = await ladeDokument(objektId(job));
    if (!dok) return;
    const roh = await kiAufruf()({ inhalt: dok.inhalt, mimeTyp: dok.mimeTyp });
    const ergebnis = leseKiErgebnis(roh);
    if (!ergebnis) throw new EndgueltigerFehler("Die Antwort der KI hat nicht das erwartete Format.");
    await db.dokument.update({
      where: { id: dok.id },
      data: { kiStatus: "FERTIG", kiErgebnis: ergebnis, kiZusammenfassung: ergebnis.zusammenfassung || null },
    });
  },
  async endgueltigGescheitert(job) {
    await db.dokument.updateMany({ where: { id: objektId(job) }, data: { kiStatus: "FEHLER" } });
  },
};
