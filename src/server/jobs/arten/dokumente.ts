// Job-Arten rund um Dokumente: Text auslesen (danach ggf. Texterkennung, eigener Job) und KI-Auswertung. Laufen im Worker (Systemkontext);
// das Auslösen selbst prüfen und protokollieren die Dienste.

import { getDocumentProxy } from "unpdf";
import { planeKiSenden } from "@/lib/ki-grundlage";
import { brauchtTexterkennung, type TextQuelle } from "@/lib/texterkennung";
import { db } from "@/server/db";
import { kiAufruf, kiAufrufErsetzt } from "@/server/ki/aufruf";
import type { AufrufEndpunkt } from "@/server/ki/endpunkt";
import { aufrufEndpunkt, KeyNichtLesbarFehler, wirksamerEndpunkt } from "@/server/ki/wirksam";
import { leseKiAntwortNachsichtig } from "@/server/ki/nachsicht";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { texterkennungVerfuegbar } from "@/server/texterkennung/verfuegbar";
import { EndgueltigerFehler, type AbgeholterJob, type JobArt } from "../registry";
import { JOB_TEXTERKENNUNG, legeJobAn } from "../warteschlange";

/** Höchstlänge des gespeicherten Texts (Zeichen). */
const MAX_TEXT = 1_000_000;

function objektId(job: AbgeholterJob): string {
  const n = job.nutzlast as { objekt?: unknown } | null;
  if (typeof n?.objekt !== "string") throw new EndgueltigerFehler("Nutzlast ohne Objekt-Id.");
  return n.objekt;
}

/** Dokument mit Inhalt für Text- und KI-Aufträge; geschützte (Paket „interessenten“) bekommt kein Auftrag je zu lesen. */
export async function ladeDokument(id: string) {
  const dok = await db.dokument.findUnique({
    where: { id },
    select: { id: true, sha256: true, mimeTyp: true, text: true, kategorie: true, textQuelle: true, ocrStatus: true, geschuetzt: true, mitUnterschriftsbild: true },
  });
  if (!dok) return null;
  if (dok.geschuetzt) throw new EndgueltigerFehler("Dieses Dokument ist geschützt und wird nicht ausgewertet.");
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

/**
 * Grenzen für den Textauszug aus PDFs (Paket „sicher“): höchstens so viele Seiten und so lange je Dokument. Darüber
 * bleibt der Teiltext erhalten, am Ende steht ein Vermerk; kein Fehler, also keine Wiederholung des Jobs. 500 Seiten
 * reichen für Verträge, Protokolle und Abrechnungen um ein Vielfaches; 60 s liegen weit unter der Sperrdauer eines
 * Jobs. Die Zeit wird je Seite geprüft (eine einzelne, sehr aufwendige Seite kann sie überziehen).
 */
export const TEXT_MAX_SEITEN = 500;
export const TEXT_MAX_MS = 60_000;

/** Vermerk am Ende eines gekürzten Textauszugs. */
export function vermerkGekuerzt(gelesen: number, gesamt: number, grund: "seiten" | "zeit"): string {
  const warum = grund === "seiten" ? `höchstens ${TEXT_MAX_SEITEN} Seiten` : `Zeitlimit ${TEXT_MAX_MS / 1000} s`;
  return `[Textauszug gekürzt: ${gelesen} von ${gesamt} Seiten gelesen (${warum}).]`;
}

/** Wie `extractText` von unpdf (mergePages), aber Seite für Seite mit Seiten- und Zeitgrenze. */
async function pdfText(inhalt: Buffer, o: { maxSeiten: number; maxMs: number; jetzt: () => number }): Promise<{ text: string; seiten: number }> {
  const pdf = await getDocumentProxy(new Uint8Array(inhalt));
  try {
    const start = o.jetzt();
    const texte: string[] = [];
    let grund: "seiten" | "zeit" | null = null;
    for (let nr = 1; nr <= pdf.numPages; nr++) {
      if (nr > o.maxSeiten) {
        grund = "seiten";
        break;
      }
      if (o.jetzt() - start > o.maxMs) {
        grund = "zeit";
        break;
      }
      const inhaltSeite = await (await pdf.getPage(nr)).getTextContent();
      texte.push(
        inhaltSeite.items
          .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
          .join(""),
      );
    }
    let text = texte.join("\n").replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n");
    if (grund) text = `${saeubereText(text).slice(0, MAX_TEXT - 200)}\n\n${vermerkGekuerzt(texte.length, pdf.numPages, grund)}`;
    return { text, seiten: pdf.numPages };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** Ausgelesener Text und Seitenzahl (nur bei PDFs, sonst null). */
export async function leseTextMitSeiten(
  inhalt: Buffer,
  mimeTyp: string,
  o: { maxSeiten?: number; maxMs?: number; jetzt?: () => number } = {},
): Promise<{ text: string; seiten: number | null }> {
  if (mimeTyp === "text/plain") return { text: saeubereText(inhalt.toString("utf8")), seiten: null };
  if (mimeTyp === "application/pdf") {
    try {
      const { text, seiten } = await pdfText(inhalt, { maxSeiten: o.maxSeiten ?? TEXT_MAX_SEITEN, maxMs: o.maxMs ?? TEXT_MAX_MS, jetzt: o.jetzt ?? Date.now });
      return { text: saeubereText(text), seiten };
    } catch (fehler) {
      throw new EndgueltigerFehler(`PDF konnte nicht gelesen werden: ${fehler instanceof Error ? fehler.message : fehler}`);
    }
  }
  return { text: "", seiten: null };
}

export async function leseTextAus(inhalt: Buffer, mimeTyp: string): Promise<string> {
  return (await leseTextMitSeiten(inhalt, mimeTyp)).text;
}

/**
 * Text auslesen (Textebene des PDFs bzw. Klartext). Ist er nahezu leer (Scan) oder ist das Dokument ein Bild, folgt
 * die Texterkennung als eigener Job – oder der Vermerk „nicht verfügbar“, wenn die Programme fehlen.
 * Ein schon per Texterkennung gewonnener Text wird nicht überschrieben.
 */
export const textAuslesen: JobArt = {
  async ausfuehren(job) {
    const id = objektId(job);
    const dok = await ladeDokument(id);
    if (!dok) return; // inzwischen gelöscht
    if (dok.textQuelle === "TEXTERKENNUNG") return;
    const { text, seiten } = await leseTextMitSeiten(dok.inhalt, dok.mimeTyp);
    const auszug = { text: text || null, textQuelle: text ? ("AUSZUG" as const) : null };
    if (!brauchtTexterkennung({ mimeTyp: dok.mimeTyp, kategorie: dok.kategorie, text, seiten })) {
      await db.dokument.update({ where: { id }, data: auszug });
      return;
    }
    const v = await texterkennungVerfuegbar();
    if (!v.verfuegbar) {
      await db.dokument.update({ where: { id }, data: { ...auszug, ocrStatus: "NICHT_VERFUEGBAR", ocrFehler: v.meldung } });
      return;
    }
    await db.$transaction(async (tx) => {
      await tx.dokument.update({ where: { id }, data: { ...auszug, ocrStatus: "AUSSTEHEND", ocrFehler: null } });
      await legeJobAn(tx, JOB_TEXTERKENNUNG, { objekt: id });
    });
  },
};

/** Platzhalter, wenn Tests den Aufruf ersetzen und kein Endpunkt eingerichtet ist. */
const TEST_ENDPUNKT: AufrufEndpunkt = { name: "Test", art: "ANTHROPIC", basisUrl: null, modell: "test", apiKey: null, kannDateien: true };

export async function endpunktFuerAuswertung(): Promise<AufrufEndpunkt> {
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

/**
 * Text für Endpunkte ohne Dateien: gespeicherter Text (Auszug oder Texterkennung), sonst jetzt auslesen (falls der
 * Job dafür noch aussteht; das ist dann ein Auszug).
 */
export async function textFuer(dok: { text: string | null; textQuelle: TextQuelle | null; inhalt: Buffer; mimeTyp: string }) {
  if (dok.text?.trim()) return { text: dok.text, textQuelle: dok.textQuelle };
  try {
    const text = (await leseTextAus(dok.inhalt, dok.mimeTyp)) || null;
    return { text, textQuelle: text ? ("AUSZUG" as const) : null };
  } catch {
    return { text: null, textQuelle: null };
  }
}

export const kiAuswertung: JobArt = {
  async ausfuehren(job) {
    const dok = await ladeDokument(objektId(job));
    if (!dok) return;
    const endpunkt = await endpunktFuerAuswertung();
    const { text, textQuelle } = endpunkt.art === "ANTHROPIC" ? { text: dok.text, textQuelle: dok.textQuelle } : await textFuer(dok);
    // Was gesendet wird (Datei, Text oder per Texterkennung gelesener Text); die Grundlage steht am Ergebnis.
    const plan = planeKiSenden({ mimeTyp: dok.mimeTyp, kategorie: dok.kategorie, text, textQuelle, ocrStatus: dok.ocrStatus, mitUnterschriftsbild: dok.mitUnterschriftsbild }, endpunkt);
    if (!plan.ok) throw new EndgueltigerFehler(plan.meldung);
    const roh = await kiAufruf()({ inhalt: dok.inhalt, mimeTyp: dok.mimeTyp, text, textQuelle }, endpunkt);
    // Nachsichtig (Paket „pflege3“): Überlanges gekürzt, Ungültiges weggelassen, beides in den Hinweisen vermerkt.
    const ergebnis = leseKiAntwortNachsichtig(roh);
    if (!ergebnis) throw new EndgueltigerFehler("Die Antwort der KI hat nicht das erwartete Format.");
    await db.dokument.update({
      where: { id: dok.id },
      data: {
        kiStatus: "FERTIG",
        kiErgebnis: ergebnis,
        kiZusammenfassung: ergebnis.zusammenfassung || null,
        kiFehler: null,
        kiAuswerter: `${endpunkt.name} (${endpunkt.modell})`.slice(0, 300),
        kiGrundlage: plan.grundlage,
      },
    });
  },
  async endgueltigGescheitert(job, meldung) {
    await db.dokument.updateMany({ where: { id: objektId(job), geschuetzt: false }, data: { kiStatus: "FEHLER", kiFehler: meldung.slice(0, 2000) } });
  },
};