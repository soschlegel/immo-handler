// Liest eine MIME-Nachricht für Tests (nur, was die App erzeugt: text/plain und Anhänge, QP oder Base64). Nur in Tests verwenden.

import { dekodiereKopf } from "@/server/gmail/nachricht";

export interface GeleseneMail {
  kopf: (name: string) => string | null;
  text: string;
  anhaenge: { name: string; mimeTyp: string; inhalt: Buffer }[];
}

function teile(roh: string): { koepfe: Map<string, string>; rumpf: string } {
  const ende = roh.indexOf("\r\n\r\n");
  const koepfe = new Map<string, string>();
  for (const z of roh.slice(0, ende).replace(/\r\n[ \t]+/g, " ").split("\r\n")) {
    const i = z.indexOf(":");
    const name = z.slice(0, i).toLowerCase();
    if (koepfe.has(name)) throw new Error(`Kopfzeile ${name} doppelt`);
    koepfe.set(name, z.slice(i + 1).trim());
  }
  return { koepfe, rumpf: roh.slice(ende + 4) };
}

function dekodiere(rumpf: string, art: string | undefined): Buffer {
  if (art === "base64") return Buffer.from(rumpf, "base64");
  if (art === "quoted-printable") return Buffer.from(rumpf.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), "latin1");
  return Buffer.from(rumpf, "latin1");
}

function dateiname(disposition: string): string {
  const mehrteilig = [...disposition.matchAll(/filename\*\d*\*?=([^;]+)/g)].map((m) => m[1].trim()).join("");
  if (mehrteilig) return decodeURIComponent(mehrteilig.replace(/^utf-8''/i, ""));
  return dekodiereKopf(/filename="?([^";]+)"?/.exec(disposition)?.[1] ?? "");
}

export function leseMime(roh: Buffer): GeleseneMail {
  const aussen = teile(roh.toString("latin1"));
  const typ = aussen.koepfe.get("content-type") ?? "";
  const grenze = /boundary="?([^";]+)"?/.exec(typ)?.[1];
  const stuecke = grenze
    ? aussen.rumpf
        .split(`--${grenze}`)
        .slice(1, -1)
        .map((t) => teile(t.replace(/^\r\n/, "").replace(/\r\n$/, "")))
    : [aussen];
  let text = "";
  const anhaenge: GeleseneMail["anhaenge"] = [];
  for (const s of stuecke) {
    const inhalt = dekodiere(s.rumpf, s.koepfe.get("content-transfer-encoding")?.toLowerCase());
    const disposition = s.koepfe.get("content-disposition") ?? "";
    if (disposition.startsWith("attachment")) anhaenge.push({ name: dateiname(disposition), mimeTyp: (s.koepfe.get("content-type") ?? "").split(";")[0], inhalt });
    else {
      let t = inhalt.toString("utf8").replace(/\r\n/g, "\n");
      if (/format=flowed/.test(s.koepfe.get("content-type") ?? "")) t = t.replace(/ \n/g, " ").replace(/^ /gm, "");
      text = t.replace(/\n$/, "");
    }
  }
  return { kopf: (name) => (aussen.koepfe.has(name) ? dekodiereKopf(aussen.koepfe.get(name)!) : null), text, anhaenge };
}
