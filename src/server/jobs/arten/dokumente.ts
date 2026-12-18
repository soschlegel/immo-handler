// Job-Arten rund um Dokumente: Text auslesen und KI-Auswertung. Laufen im Worker (Systemkontext);
// das Auslösen selbst prüfen und protokollieren die Dienste.

import { extractText } from "unpdf";
import { db } from "@/server/db";
import { kiAufruf, kiAufrufErsetzt } from "@/server/ki/aufruf";
import type { AufrufEndpunkt } from "@/server/ki/endpunkt";
import { aufrufEndpunkt, KeyNichtLesbarFehler, wirksamerEndpunkt } from "@/server/ki/wirksam";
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
  const dok = await db.dokument.findUnique({ where: { id }, select: { id: true, sha256: true, mimeTyp: true, text: true } });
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

/** Platzhalter, wenn Tests den Aufruf ersetzen und kein Endpunkt eingerichtet ist. */
const TEST_ENDPUNKT: AufrufEndpunkt = { name: "Test", art: "ANTHROPIC", basisUrl: null, modell: "test", apiKey: null, kannDateien: true };

async function endpunktFuerAuswertung(): Promise<AufrufEndpunkt> {
  let endpunkt: AufrufEndpunkt | null;
  try {
    endpunkt = aufrufEndpunkt(await wirksamerEndpunkt());
  } catch (fehler) {
    if (fehler instanceof KeyNichtLesbarFehler) throw new EndgueltigerFehler(fehler.message);
    throw fehler;
  }
  if (endpunkt) return endpunkt;
  if (kiAufrufErsetzt()) return TEST_ENDPUNKT;
  throw new EndgueltigerFehler("Die KI-Auswertung ist nicht eingerichtet (kein aktiver KI-Endpunkt).");
}

/** Text für Endpunkte ohne Dateien: gespeicherter Text, sonst jetzt auslesen (falls der Job dafür noch aussteht). */
async function textFuer(dok: { text: string | null; inhalt: Buffer; mimeTyp: string }): Promise<string | null> {
  if (dok.text?.trim()) return dok.text;
  try {
    return (await leseTextAus(dok.inhalt, dok.mimeTyp)) || null;
  } catch {
    return null;
  }
}

export const kiAuswertung: JobArt = {
  async ausfuehren(job) {
    const dok = await ladeDokument(objektId(job));
    if (!dok) return;
    const endpunkt = await endpunktFuerAuswertung();
    const text = endpunkt.art === "ANTHROPIC" ? dok.text : await textFuer(dok);
    const roh = await kiAufruf()({ inhalt: dok.inhalt, mimeTyp: dok.mimeTyp, text }, endpunkt);
    const ergebnis = leseKiErgebnis(roh);
    if (!ergebnis) throw new EndgueltigerFehler("Die Antwort der KI hat nicht das erwartete Format.");
    await db.dokument.update({
      where: { id: dok.id },
      data: {
        kiStatus: "FERTIG",
        kiErgebnis: ergebnis,
        kiZusammenfassung: ergebnis.zusammenfassung || null,
        kiFehler: null,
        kiAuswerter: `${endpunkt.name} (${endpunkt.modell})`.slice(0, 300),
      },
    });
  },
  async endgueltigGescheitert(job, meldung) {
    await db.dokument.updateMany({ where: { id: objektId(job) }, data: { kiStatus: "FEHLER", kiFehler: meldung.slice(0, 2000) } });
  },
};