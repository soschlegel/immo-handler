// Liest das Formular des Teilen-Ziels (multipart/form-data) mit einer harten Grenze für den ganzen Rumpf.
// Der Rumpf wird höchstens bis zur Grenze gelesen (nicht der Angabe in Content-Length vertrauen); erst danach
// zerlegt `Response.formData()` ihn. Feldnamen wie im Manifest (`share_target.params`).

import type { HochgeladeneDatei } from "@/server/dienste/dokumente";

export const FELD_DATEIEN = "dateien";
export const FELD_TITEL = "title";
export const FELD_TEXT = "text";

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
export async function leseBegrenzt(strom: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array<ArrayBuffer>> {
  if (!strom) return new Uint8Array(0);
  const leser = strom.getReader();
  const teile: Uint8Array[] = [];
  let laenge = 0;
  try {
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      laenge += value.byteLength;
      if (laenge > max) {
        await leser.cancel().catch(() => undefined);
        throw new ZuGrossFehler();
      }
      teile.push(value);
    }
  } finally {
    leser.releaseLock();
  }
  const ergebnis = new Uint8Array(laenge);
  let pos = 0;
  for (const t of teile) {
    ergebnis.set(t, pos);
    pos += t.byteLength;
  }
  return ergebnis;
}

export interface TeilenFormular {
  dateien: HochgeladeneDatei[];
  titel: string | null;
  text: string | null;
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
  return { dateien, titel: feld(FELD_TITEL), text: feld(FELD_TEXT) };
}
