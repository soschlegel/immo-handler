// Liest das Formular des Teilen-Ziels (multipart/form-data) mit einer harten Grenze für den ganzen Rumpf.
// Der Rumpf wird höchstens bis zur Grenze gelesen (nicht der Angabe in Content-Length vertrauen); erst danach
// zerlegt `Response.formData()` ihn. Feldnamen wie im Manifest (`share_target.params`).

import type { HochgeladeneDatei } from "@/server/dienste/dokumente";
import { leseStromBegrenzt } from "@/server/http-begrenzt";

export const FELD_DATEIEN = "dateien";
export const FELD_TITEL = "title";
export const FELD_TEXT = "text";
/** „ja“: mehrere Fotos als ein PDF ablegen (Paket „fotos“; nur der Dialog im Eingang, nicht das Teilen-Menü). */
export const FELD_ZUSAMMEN = "zusammen";

export class ZuGrossFehler extends Error {
  constructor() {
    super("Das Formular ist zu groß.");
    this.name = "ZuGrossFehler";
  }
}

export class FormularFehler extends Error {
  constructor(message = "Das Formular ist unvollständig oder unlesbar.") {
    super(message);
    this.name = "FormularFehler";
  }
}

/** true für `multipart/form-data` mit Grenze. */
export function istMultipart(contentType: string | null): boolean {
  if (!contentType) return false;
  const [art, ...rest] = contentType.split(";");
  return art.trim().toLowerCase() === "multipart/form-data" && rest.some((p) => p.trim().toLowerCase().startsWith("boundary="));
}

/** Liest einen Datenstrom bis höchstens `max` Bytes; darüber `ZuGrossFehler` (der Rest wird nicht mehr gelesen). */
export function leseBegrenzt(strom: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array<ArrayBuffer>> {
  return leseStromBegrenzt(strom, max, () => new ZuGrossFehler());
}

export interface TeilenFormular {
  dateien: HochgeladeneDatei[];
  titel: string | null;
  text: string | null;
  zusammen: boolean;
}

/** Liest und zerlegt das Formular. Wirft `ZuGrossFehler` bzw. `FormularFehler`. */
export async function leseTeilenFormular(request: Request, maxBytes: number): Promise<TeilenFormular> {
  const typ = request.headers.get("content-type");
  if (!istMultipart(typ)) throw new FormularFehler("Erwartet wird multipart/form-data.");
  const angegeben = Number(request.headers.get("content-length"));
  if (Number.isFinite(angegeben) && angegeben > maxBytes) throw new ZuGrossFehler();
  const rumpf = await leseBegrenzt(request.body, maxBytes);
  let daten: FormData;
  try {
    daten = await new Response(rumpf, { headers: { "content-type": typ as string } }).formData();
  } catch {
    throw new FormularFehler();
  }
  const dateien: HochgeladeneDatei[] = [];
  for (const wert of daten.getAll(FELD_DATEIEN)) {
    if (typeof wert === "string") continue;
    if (wert.size === 0 && !wert.name) continue; // leeres Dateifeld
    dateien.push({ name: wert.name ?? "", inhalt: new Uint8Array(await wert.arrayBuffer()) });
  }
  const feld = (name: string) => {
    const w = daten.get(name);
    return typeof w === "string" ? w : null;
  };
  return { dateien, titel: feld(FELD_TITEL), text: feld(FELD_TEXT), zusammen: daten.getAll(FELD_ZUSAMMEN).includes("ja") };
}
