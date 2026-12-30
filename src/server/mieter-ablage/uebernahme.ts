// Übernimmt Uploads aus dem Eingangs-Ordner des Mieter-Images in die Ablage der Verwaltung (Paket „ablage“). In diesen Ordner schreibt ein
// Container, der öffentlich erreichbar ist; nichts darin gilt als geprüft:
//
// - Gesucht wird nur, wozu es eine Zeile mit `imEingang` gibt, unter ihrem SHA-256. Kein Pfad entsteht aus einem Dateinamen, der Ordner ist flach.
// - Geöffnet wird ohne Links zu folgen und ohne zu warten (FIFO), gelesen nur eine reguläre Datei und nur bis zur Höchstgröße. Danach zählen nur noch
//   die gelesenen Bytes: Sie müssen den Hash der Zeile ergeben und werden neu geschrieben, nie verlinkt oder verschoben – wer die Datei drüben noch
//   offen hat, änderte sonst später das Original.
// - Typ am Inhalt, mit den Regeln beim Hochladen: Schadensfotos nur JPEG (dort immer neu kodiert), Nachweise JPEG oder PDF ohne aktive Inhalte. Name,
//   Typ und Größe in der Zeile setzt die Übernahme selbst.
// - Dass eine Datei mit diesem Hash schon in der Ablage liegt, genügt nie: Sonst käme mit einem bekannten Hash eine fremde Datei in die Freigabe.
// - Abgelehntes wird gelöscht. Die Zeile bleibt mit Größe 0 stehen (sie zählt nicht mehr zum Platz im Eingang, src/server/mieter-eingang.ts), und die Verwaltung sieht den Hinweis (src/lib/im-eingang.ts).
//
// Aus dem Eingang verschwindet eine übernommene Datei erst, wenn sie in der Freigabe liegt (`raeumeEingangAuf` nach `gleicheFreigabeAb`): So hat der
// Mieter keine Lücke. Der Worker lädt kein sharp; deshalb wird hier nichts neu kodiert.

import { constants } from "node:fs";
import { lstat, open, readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { MAX_UNTERLAGE_BYTES, MAX_UNTERLAGE_SEITEN, type UnterlageArt } from "@/lib/interessenten/arten";
import { unterlageName } from "@/lib/interessenten/unterlage-name";
import { flaecheErlaubt, FOTO_MAX_PIXEL, masseAmInhalt } from "@/server/bildmasse";
import { db } from "@/server/db";
import { raeumeDateiAuf, sperreDatei } from "@/server/dienste/dokument-ablage";
import { pruefeFremdesPdf } from "@/server/pdf/fremdes-pdf";
import { erkenneTyp, istSha256, legeDateiAb, MAX_GROESSE, mieterDateiPfad, sha256 } from "@/server/speicher";

/** Fremdes und Reste abgebrochener Uploads verschwinden nach dieser Zeit. */
const REST_MS = 60 * 60 * 1000;
/** Länger als der längste Upload (20 s) hält das Mieter-Image die Sperre einer Datei nicht. */
const TX = { timeout: 30_000 } as const;

export type EingangsDatei = { art: "fehlt" } | { art: "abgelehnt"; grund: string } | { art: "ok"; inhalt: Buffer };

/** Liest eine Datei aus dem Eingang (siehe Dateikopf). Wirft nur bei unerwarteten Fehlern des Dateisystems. */
export async function leseEingang(wurzel: string, hash: string): Promise<EingangsDatei> {
  const pfad = mieterDateiPfad("eingang", hash, wurzel);
  let datei;
  try {
    // Unter Windows (nur Entwicklung) gibt es O_NOFOLLOW nicht; dort hält nur diese Vorprüfung Links ab.
    if (!(await lstat(pfad)).isFile()) return { art: "abgelehnt", grund: "keine gewöhnliche Datei" };
    datei = await open(pfad, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch (fehler) {
    const code = (fehler as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return { art: "fehlt" };
    if (code === "ELOOP") return { art: "abgelehnt", grund: "keine gewöhnliche Datei" };
    if (code === "EACCES" || code === "EPERM") return { art: "abgelehnt", grund: "nicht lesbar" };
    throw fehler;
  }
  try {
    const info = await datei.stat();
    if (!info.isFile()) return { art: "abgelehnt", grund: "keine gewöhnliche Datei" };
    if (info.size > MAX_GROESSE) return { art: "abgelehnt", grund: "zu groß" };
    // Ein Byte mehr als gemeldet: Wächst die Datei beim Lesen, fällt es auf, und gelesen wird nie mehr als die Höchstgröße.
    const puffer = Buffer.alloc(info.size + 1);
    let gelesen = 0;
    while (gelesen < puffer.length) {
      const { bytesRead } = await datei.read(puffer, gelesen, puffer.length - gelesen, gelesen);
      if (bytesRead === 0) break;
      gelesen += bytesRead;
    }
    const inhalt = puffer.subarray(0, gelesen);
    if (gelesen !== info.size || sha256(inhalt) !== hash) return { art: "abgelehnt", grund: "Inhalt passt nicht zum Namen" };
    return { art: "ok", inhalt };
  } finally {
    await datei.close();
  }
}

/** Wofür der Inhalt taugt: Schadensfotos nur JPEG, Nachweise JPEG oder PDF. */
async function pruefeInhalt(inhalt: Buffer): Promise<{ typ: "image/jpeg" | "application/pdf" } | { grund: string }> {
  const typ = erkenneTyp(inhalt);
  if (typ === "image/jpeg") return flaecheErlaubt(masseAmInhalt(inhalt), FOTO_MAX_PIXEL) ? { typ } : { grund: "Bild beschädigt oder zu viele Bildpunkte" };
  if (typ !== "application/pdf") return { grund: "Dateityp nicht erlaubt" };
  if (inhalt.length > MAX_UNTERLAGE_BYTES) return { grund: "PDF zu groß" };
  const p = await pruefeFremdesPdf(inhalt, MAX_UNTERLAGE_SEITEN);
  return p.ok ? { typ } : { grund: "PDF nicht annehmbar" };
}

/** Der Name aus der Zeile zählt nur, wenn die App ihn so vergeben hätte. */
function geprueferName(art: UnterlageArt, dateiname: string, typ: string): string {
  const nr = Number(/-(\d{1,3})\.[a-z]+$/.exec(dateiname)?.[1] ?? 1);
  return unterlageName(art, nr, typ);
}

async function loescheAusEingang(wurzel: string, name: string): Promise<void> {
  // unlink statt rm: folgt keinem Link und steigt nie in Ordner hinab.
  await unlink(join(wurzel, "eingang", name)).catch((fehler: NodeJS.ErrnoException) => {
    if (fehler.code !== "ENOENT") console.error(`Eingang des Mieter-Images: Eintrag lässt sich nicht löschen (${fehler.code}).`);
  });
}

/** Übernimmt eine Datei für alle Zeilen, die auf sie warten; Zahl der Zeilen. */
async function uebernimm(hash: string, inhalt: Buffer, typ: "image/jpeg" | "application/pdf"): Promise<number> {
  const groesse = inhalt.length;
  try {
    return await db.$transaction(async (tx) => {
      await sperreDatei(tx, hash);
      const fotos = typ === "image/jpeg" ? await tx.schadenFoto.findMany({ where: { sha256: hash, imEingang: true }, select: { id: true, reihenfolge: true } }) : [];
      const unterlagen = await tx.interessentUnterlage.findMany({ where: { sha256: hash, imEingang: true }, select: { id: true, art: true, dateiname: true } });
      if (fotos.length + unterlagen.length === 0) return 0;
      await legeDateiAb(inhalt);
      for (const f of fotos) await tx.schadenFoto.update({ where: { id: f.id }, data: { imEingang: false, mimeTyp: typ, groesse, dateiname: `foto-${f.reihenfolge}.jpg` }, select: { id: true } });
      for (const u of unterlagen) await tx.interessentUnterlage.update({ where: { id: u.id }, data: { imEingang: false, mimeTyp: typ, groesse, dateiname: geprueferName(u.art, u.dateiname, typ) }, select: { id: true } });
      return fotos.length + unterlagen.length;
    }, TX);
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}

export interface Uebernahme {
  uebernommen: number;
  abgelehnt: number;
}

/** Ein Durchgang über alle wartenden Uploads. Ein Fehler bei einer Datei hält die übrigen nicht auf. */
export async function uebernimmEingang(wurzel: string): Promise<Uebernahme> {
  const wartend = { where: { imEingang: true }, select: { sha256: true } } as const;
  const hashes = new Set([...(await db.schadenFoto.findMany(wartend)), ...(await db.interessentUnterlage.findMany(wartend))].map((x) => x.sha256).filter(istSha256));
  const ergebnis: Uebernahme = { uebernommen: 0, abgelehnt: 0 };
  for (const hash of hashes) {
    try {
      const datei = await leseEingang(wurzel, hash);
      if (datei.art === "fehlt") continue;
      const p = datei.art === "ok" ? await pruefeInhalt(datei.inhalt) : { grund: datei.grund };
      if (datei.art === "ok" && "typ" in p) ergebnis.uebernommen += await uebernimm(hash, datei.inhalt, p.typ);
      else if ("grund" in p) {
        console.error(`Eingang des Mieter-Images: Datei ${hash.slice(0, 12)}… abgelehnt (${p.grund}).`);
        await loescheAusEingang(wurzel, hash);
        const abgelehnt = { where: { sha256: hash, imEingang: true }, data: { groesse: 0 } };
        await db.schadenFoto.updateMany(abgelehnt);
        await db.interessentUnterlage.updateMany(abgelehnt);
        ergebnis.abgelehnt++;
      }
    } catch (fehler) {
      console.error(`Eingang des Mieter-Images: Datei ${hash.slice(0, 12)}… nicht übernommen:`, fehler instanceof Error ? fehler.message : fehler);
    }
  }
  return ergebnis;
}

/** Entfernt aus dem Eingang, worauf keine wartende Zeile mehr zeigt (übernommen, vom Mieter entfernt, abgebrochen), und alte Reste. */
export async function raeumeEingangAuf(wurzel: string, jetzt: Date = new Date()): Promise<number> {
  let entfernt = 0;
  for (const e of await readdir(join(wurzel, "eingang"), { withFileTypes: true })) {
    if (e.isDirectory()) continue; // legt die App nie an; nie hinabsteigen
    try {
      if (!istSha256(e.name)) {
        const { mtimeMs } = await lstat(join(wurzel, "eingang", e.name));
        if (Math.abs(jetzt.getTime() - mtimeMs) < REST_MS) continue;
        await loescheAusEingang(wurzel, e.name);
        entfernt++;
        continue;
      }
      // Unter der Sperre der Datei: Ein laufender Upload hält sie vom Schreiben der Datei bis zum Commit seiner Zeile.
      const weg = await db.$transaction(async (tx) => {
        await sperreDatei(tx, e.name);
        const wartend = { where: { sha256: e.name, imEingang: true } };
        if ((await tx.schadenFoto.count(wartend)) + (await tx.interessentUnterlage.count(wartend)) > 0) return false;
        await loescheAusEingang(wurzel, e.name);
        return true;
      }, TX);
      if (weg) entfernt++;
    } catch (fehler) {
      if ((fehler as NodeJS.ErrnoException).code !== "ENOENT") console.error("Eingang des Mieter-Images aufräumen:", fehler instanceof Error ? fehler.message : fehler);
    }
  }
  return entfernt;
}
