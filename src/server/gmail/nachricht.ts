// Auswertung einer Gmail-Nachricht (format=full): Kopfzeilen, Klartext, Anhänge. Reine Funktionen.
// Gmail liefert Inhalte bereits ohne Transfer-Kodierung, aber als base64url; der Zeichensatz steht im Content-Type.

import { leseKennungen } from "@/lib/mail/regeln";
import { cidVerweise, einbettungsMerkmal, type EinbettungsMerkmal } from "./bilder";
import { htmlZuText } from "./html-text";

export interface GmailTeil {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: { name: string; value: string }[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: GmailTeil[];
}

export interface GmailNachricht {
  id: string;
  threadId?: string;
  internalDate?: string;
  payload?: GmailTeil;
}

export interface Adresse {
  name: string | null;
  adresse: string;
}

export interface AnhangInfo {
  dateiname: string;
  mimeTyp: string;
  /** Größe laut Gmail (Bytes) */
  groesse: number;
  attachmentId: string | null;
  /** Inhalt, wenn Gmail ihn direkt mitliefert */
  daten: Buffer | null;
  /** Merkmal eines eingebetteten Bildes (Signatur, Logo); entschieden wird erst mit dem Inhalt (bilder.ts) */
  einbettung: EinbettungsMerkmal | null;
}

export interface AusgewerteteNachricht {
  gmailId: string;
  threadId: string;
  von: string;
  vonAdresse: string;
  an: Adresse[];
  cc: Adresse[];
  anText: string;
  ccText: string;
  betreff: string;
  datum: Date;
  messageId: string | null;
  /** Paket „mailversand“: gültige Kennungen aus References, für eine Antwort im Gesprächsfaden */
  referenzen: string | null;
  text: string;
  anhaenge: AnhangInfo[];
}

/** Höchstlängen der gespeicherten Felder. */
export const MAX_TEXT = 200_000;
const MAX_KOPF = 2000;

export function base64urlZuBuffer(daten: string): Buffer {
  return Buffer.from(daten.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

/** Text in einem Zeichensatz; unbekannte Zeichensätze als UTF-8 (fehlerhafte Bytes werden ersetzt). */
export function dekodiere(bytes: Uint8Array, zeichensatz: string | null): string {
  const cs = (zeichensatz ?? "utf-8").trim().replace(/^["']|["']$/g, "").toLowerCase() || "utf-8";
  try {
    return new TextDecoder(cs === "us-ascii" || cs === "ascii" ? "windows-1252" : cs).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

/** Kodierte Wörter nach RFC 2047 (=?charset?B|Q?…?=), auch über mehrere Wörter; Leerraum dazwischen entfällt. */
export function dekodiereKopf(wert: string): string {
  const muster = /=\?([^?\s]+)\?([bqBQ])\?([^?\s]*)\?=/g;
  return wert
    .replace(/(=\?[^?\s]+\?[bqBQ]\?[^?\s]*\?=)\s+(?==\?)/g, "$1")
    .replace(muster, (_ganz, cs: string, art: string, inhalt: string) => {
      const zeichensatz = cs.split("*")[0];
      let bytes: Buffer;
      if (art.toUpperCase() === "B") bytes = Buffer.from(inhalt, "base64");
      else {
        const q = inhalt.replace(/_/g, " ");
        const teile: number[] = [];
        for (let i = 0; i < q.length; i++) {
          if (q[i] === "=" && /^[0-9a-fA-F]{2}$/.test(q.slice(i + 1, i + 3))) {
            teile.push(parseInt(q.slice(i + 1, i + 3), 16));
            i += 2;
          } else teile.push(q.charCodeAt(i) & 0xff);
        }
        bytes = Buffer.from(teile);
      }
      return dekodiere(bytes, zeichensatz);
    });
}

/** Steuerzeichen raus, Leerraum zusammenfassen, kürzen. */
function saeubere(text: string, max: number): string {
  return text
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Zerlegt eine Adressliste („Name <a@b>, c@d, "Nach, Name" <e@f>“) unter Beachtung von Anführungszeichen. */
export function leseAdressliste(wert: string): Adresse[] {
  const teile: string[] = [];
  let aktuell = "";
  let inAnf = false;
  let inSpitz = false;
  for (const z of wert) {
    if (z === '"' && !inSpitz) inAnf = !inAnf;
    else if (z === "<" && !inAnf) inSpitz = true;
    else if (z === ">" && !inAnf) inSpitz = false;
    if ((z === "," || z === ";") && !inAnf && !inSpitz) {
      teile.push(aktuell);
      aktuell = "";
    } else aktuell += z;
  }
  teile.push(aktuell);
  const ergebnis: Adresse[] = [];
  for (const roh of teile) {
    const t = roh.trim();
    if (!t) continue;
    const spitz = /<([^<>]*)>\s*$/.exec(t);
    const adresse = (spitz ? spitz[1] : t).trim().toLowerCase();
    if (!adresse.includes("@")) continue;
    let name = spitz ? t.slice(0, spitz.index).trim() : "";
    name = name.replace(/^"([\s\S]*)"$/, "$1").replace(/\\(.)/g, "$1").trim();
    ergebnis.push({ name: name ? saeubere(name, 200) : null, adresse: saeubere(adresse, 254) });
  }
  return ergebnis;
}

function kopf(teil: GmailTeil | undefined, name: string): string | null {
  const h = teil?.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : null;
}

function zeichensatzAus(contentType: string | null): string | null {
  const m = /charset\s*=\s*("?)([^";\s]+)\1/i.exec(contentType ?? "");
  return m ? m[2] : null;
}

function istAnhangTeil(teil: GmailTeil): boolean {
  const disp = (kopf(teil, "Content-Disposition") ?? "").toLowerCase();
  return Boolean(teil.filename) || disp.startsWith("attachment");
}

/** Bild mit Content-ID oder „inline“: kommt als Anhang in Frage, auch ohne Dateinamen (Entscheidung in bilder.ts). */
function istBildTeil(teil: GmailTeil): boolean {
  const disp = (kopf(teil, "Content-Disposition") ?? "").toLowerCase();
  return (teil.mimeType ?? "").toLowerCase().startsWith("image/") && (Boolean(kopf(teil, "Content-ID")) || disp.startsWith("inline"));
}

const BILD_ENDUNG: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };

function textVon(teil: GmailTeil): string {
  if (!teil.body?.data) return "";
  return dekodiere(base64urlZuBuffer(teil.body.data), zeichensatzAus(kopf(teil, "Content-Type")));
}

function alleTeile(teil: GmailTeil | undefined, liste: GmailTeil[] = []): GmailTeil[] {
  if (!teil) return liste;
  liste.push(teil);
  for (const t of teil.parts ?? []) alleTeile(t, liste);
  return liste;
}

function dateinameVon(teil: GmailTeil): string {
  const ersatz = BILD_ENDUNG[(teil.mimeType ?? "").toLowerCase()] ? `bild.${BILD_ENDUNG[(teil.mimeType ?? "").toLowerCase()]}` : "anhang";
  const roh = teil.filename || /name\s*=\s*"?([^";]+)"?/i.exec(kopf(teil, "Content-Type") ?? "")?.[1] || ersatz;
  return saeubere(dekodiereKopf(roh), 200) || ersatz;
}

function leseDatum(wert: string | null, internalDate: string | undefined): Date {
  if (wert) {
    const d = new Date(wert.replace(/\s*\([^)]*\)\s*$/, ""));
    if (!Number.isNaN(d.getTime())) return d;
  }
  const ms = Number(internalDate);
  return Number.isFinite(ms) && ms > 0 ? new Date(ms) : new Date(0);
}

export function werteNachrichtAus(n: GmailNachricht): AusgewerteteNachricht {
  const p = n.payload;
  const vonRoh = dekodiereKopf(kopf(p, "From") ?? "");
  const vonListe = leseAdressliste(vonRoh);
  const anRoh = dekodiereKopf(kopf(p, "To") ?? "");
  const ccRoh = dekodiereKopf(kopf(p, "Cc") ?? "");

  const teile = alleTeile(p).filter((t) => !(t.parts && t.parts.length > 0)); // ohne Container (multipart/…)
  let klartext: string | null = null;
  let html: string | null = null;
  const kandidaten: GmailTeil[] = [];
  for (const t of teile) {
    const typ = (t.mimeType ?? "").toLowerCase();
    if (istAnhangTeil(t) || istBildTeil(t)) kandidaten.push(t);
    else if (typ === "text/plain" && klartext === null) klartext = textVon(t);
    else if (typ === "text/html" && html === null) html = textVon(t);
  }
  // Erst nach dem HTML-Teil: Bilder, auf die er mit cid: verweist, sind eingebettet (auch mit „attachment“).
  const verweise = cidVerweise(html);
  const anhaenge: AnhangInfo[] = kandidaten.map((t) => {
    const dateiname = dateinameVon(t);
    const mimeTyp = (t.mimeType ?? "").toLowerCase() || "application/octet-stream";
    return {
      dateiname,
      mimeTyp,
      groesse: t.body?.size ?? 0,
      attachmentId: t.body?.attachmentId ?? null,
      daten: t.body?.data ? base64urlZuBuffer(t.body.data) : null,
      einbettung: einbettungsMerkmal({
        mimeTyp,
        disposition: kopf(t, "Content-Disposition"),
        contentId: kopf(t, "Content-ID"),
        dateiname,
        verweise,
      }),
    };
  });

  const text = (klartext !== null && klartext.trim() ? klartext : html !== null ? htmlZuText(html) : (klartext ?? ""))
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .slice(0, MAX_TEXT);

  return {
    gmailId: n.id,
    threadId: n.threadId ?? n.id,
    von: saeubere(vonRoh, MAX_KOPF),
    vonAdresse: vonListe[0]?.adresse ?? "",
    an: leseAdressliste(anRoh),
    cc: leseAdressliste(ccRoh),
    anText: saeubere(anRoh, MAX_KOPF),
    ccText: saeubere(ccRoh, MAX_KOPF),
    betreff: saeubere(dekodiereKopf(kopf(p, "Subject") ?? ""), 1000),
    datum: leseDatum(kopf(p, "Date"), n.internalDate),
    messageId: kopf(p, "Message-ID") ? saeubere(kopf(p, "Message-ID")!, 500) : null,
    referenzen: leseKennungen(kopf(p, "References")).join(" ").slice(0, 5000) || null,
    text,
    anhaenge,
  };
}
