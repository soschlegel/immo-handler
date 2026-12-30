// Upload eines Dokuments über die REST-API (POST /api/v1/dokumente, multipart/form-data): Rumpf begrenzt lesen
// und in die Eingabe des Dienstes `legeDokumentAn` umsetzen. Prüfung der Datei (Inhalt, Endung, Größe) und der
// Metadaten macht der Dienst – dieselben Regeln wie beim Upload in der Web-Oberfläche.

import { AnfrageZuGrossFehler, EingabeFehler } from "@/server/access/fehler";
import { quelleAus } from "@/server/formular-dateien";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { MAX_GROESSE } from "@/server/speicher";
import { istMultipart, leseBegrenzt, ZuGrossFehler } from "@/server/teilen/formular";

export const FELD_DATEI = "datei";
/** Grenze für den ganzen Rumpf: Datei bzw. alle Fotos zusammen (25 MB) plus Platz für Metadaten und Trenner. */
export const MAX_UPLOAD_BYTES = MAX_GROESSE + 256 * 1024;

/** Erlaubte Textfelder (wie im Upload-Formular der Oberfläche, ohne die Freigabe für Mieter: die setzt nur ein Mensch). */
export const UPLOAD_TEXTFELDER = [
  "titel",
  "kategorie",
  "datum",
  "notiz",
  "abrechnungsRolle",
  "vorgang",
  "wohnobjektId",
  "wohnungId",
  "mietverhaeltnisId",
  "abrechnungId",
] as const;

const MELDUNG_TYP = "Bitte als multipart/form-data senden: Datei im Feld „datei“, Metadaten als Textfelder.";
const MELDUNG_GROESSE = "Die Datei ist größer als 25 MB (mehrere Fotos zählen zusammen).";

/** Liest den Rumpf höchstens bis `max` Bytes (Content-Length vorab, beim Lesen erzwungen) und zerlegt ihn. */
export async function leseUploadFormular(request: Request, max = MAX_UPLOAD_BYTES): Promise<FormData> {
  const typ = request.headers.get("content-type");
  if (!istMultipart(typ)) throw new EingabeFehler({ _: MELDUNG_TYP }, MELDUNG_TYP);
  const angegeben = Number(request.headers.get("content-length"));
  if (Number.isFinite(angegeben) && angegeben > max) throw new AnfrageZuGrossFehler(MELDUNG_GROESSE);
  let rumpf: Uint8Array<ArrayBuffer>;
  try {
    rumpf = await leseBegrenzt(request.body, max);
  } catch (fehler) {
    if (fehler instanceof ZuGrossFehler) throw new AnfrageZuGrossFehler(MELDUNG_GROESSE);
    throw fehler;
  }
  try {
    return await new Response(rumpf, { headers: { "content-type": typ as string } }).formData();
  } catch {
    throw new EingabeFehler({ _: "Das Formular ist unvollständig oder unlesbar." }, "Das Formular ist unvollständig oder unlesbar.");
  }
}

/**
 * Formular → Eingabe für `legeDokumentAn`: mindestens eine Datei im Feld „datei“ (mehrere nur als Fotos, die der
 * Aufrufer über `alsEineDatei` zu einem PDF macht, Paket „fotos“), sonst nur bekannte Textfelder, jedes höchstens
 * einmal. Wirft EingabeFehler mit Meldungen je Feld.
 */
export function formularZuDokumentEingabe(form: FormData): { eingabe: Record<string, string>; dateien: DateiQuelle[] } {
  const fehler: Record<string, string> = {};
  const eingabe: Record<string, string> = {};
  const dateien: File[] = [];
  for (const [name, wert] of form.entries()) {
    if (name === FELD_DATEI) {
      if (typeof wert === "string") fehler[FELD_DATEI] = "Bitte eine Datei senden, keinen Text.";
      else dateien.push(wert);
      continue;
    }
    if (!(UPLOAD_TEXTFELDER as readonly string[]).includes(name)) {
      fehler[name] = "Unbekanntes Feld.";
    } else if (typeof wert !== "string") {
      fehler[name] = "Bitte einen Text senden, keine Datei.";
    } else if (name in eingabe) {
      fehler[name] = "Feld mehrfach angegeben.";
    } else {
      eingabe[name] = wert;
    }
  }
  if (dateien.length === 0 && !fehler[FELD_DATEI]) fehler[FELD_DATEI] = "Bitte eine Datei im Feld „datei“ senden.";
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler);
  if (dateien.reduce((s, d) => s + d.size, 0) > MAX_GROESSE) throw new AnfrageZuGrossFehler(MELDUNG_GROESSE);
  return { eingabe, dateien: dateien.map(quelleAus) };
}
