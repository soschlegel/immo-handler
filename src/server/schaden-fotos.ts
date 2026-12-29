// Fotos eines Schadens aufbereiten und ablegen (Paket „schaeden“), gemeinsam für Verwaltung und Mieterbereich. Ohne Akteur:
// Rechte, Mietverhältnis und Begrenzungen prüfen die Dienste VOR dem Aufruf.
//
// - Jede Datei wird am Inhalt geprüft (nur JPEG, PNG, WebP; der gemeldete Typ und die Endung zählen nicht) und an ihren
//   Maßen, bevor etwas dekodiert wird (PNG und WebP strenger, weil sharp sie vollständig dekodiert).
// - Gespeichert wird nie das Original, sondern ein über sharp neu kodiertes JPEG (`bildFuerPdf` mit `immerNeu`): gedreht,
//   verkleinert, ohne Ort, Gerät und andere eingebettete Inhalte. Geht das nicht, wird das Foto abgelehnt.
// - Der Dateiname entsteht hier („foto-3.jpg“); der Name des Absenders wird nicht übernommen.
//
// Nutzt sharp: nicht aus Dateien importieren, die der Worker lädt (AGENTS.md).

import { istMieterImage } from "@/lib/mieter-image";
import { FOTO_KANTE, FOTO_QUALITAET, FOTO_TYPEN, MAX_FOTOS_EINGABE, meldungFotosZuGross } from "@/lib/fotos-dokument";
import { MAX_FOTOS_MIETER, MAX_FOTOS_SCHADEN } from "@/lib/schaeden/arten";
import { EingabeFehler, RegelFehler } from "@/server/access/fehler";
import { flaecheErlaubt, FOTO_MAX_PIXEL, masseAmInhalt, ORIGINAL_MAX_PIXEL } from "@/server/bildmasse";
import { db, type Tx } from "@/server/db";
import type { Plaetze } from "@/server/last/plaetze";
import { bildFuerPdf } from "@/server/pdf/bilder";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { erkenneTyp, legeDateiAb, MAX_GROESSE, sha256 } from "@/server/speicher";
import { raeumeDateiAuf, sperreDatei } from "@/server/dienste/dokument-ablage";

export const FOTO_FELD = "fotos";
export const MELDUNG_NUR_FOTOS = "Nur Fotos als JPEG, PNG oder WebP sind erlaubt.";

export interface FertigesFoto {
  inhalt: Uint8Array;
  hash: string;
}

/** Ein Datei-Feld ohne Auswahl schickt eine leere Datei ohne Namen; über Server Actions kommt sie als „blob“ an. */
const ohneAuswahl = (q: DateiQuelle) => q.groesse === 0 && ["", "blob", "undefined"].includes(q.name);

/** Leere Einträge eines Datei-Felds entfallen; Zahl und Größe werden vor dem Lesen geprüft. */
export function pruefeFotoAuswahl(quellen: readonly DateiQuelle[], hoechstens: number): DateiQuelle[] {
  const echte = quellen.filter((q) => !ohneAuswahl(q));
  const fehler = (meldung: string) => new EingabeFehler({ [FOTO_FELD]: meldung });
  if (echte.length > hoechstens) throw fehler(`Höchstens ${hoechstens} Fotos auf einmal.`);
  if (echte.some((q) => q.groesse > MAX_GROESSE)) throw fehler("Ein Foto ist größer als 25 MB.");
  const summe = echte.reduce((n, q) => n + q.groesse, 0);
  if (summe > MAX_FOTOS_EINGABE) throw fehler(meldungFotosZuGross(summe));
  return echte;
}

/** Prüft und kodiert die Fotos nacheinander (im Speicher liegt immer nur ein Original). */
export async function bereiteFotosAuf(quellen: readonly DateiQuelle[], platz: Plaetze): Promise<FertigesFoto[]> {
  if (quellen.length === 0) return [];
  return platz.mit(async () => {
    const fertig: FertigesFoto[] = [];
    for (const [i, q] of quellen.entries()) {
      const fehler = (meldung: string) => new EingabeFehler({ [FOTO_FELD]: `Foto ${i + 1}: ${meldung}` });
      const inhalt = await q.lese();
      const typ = inhalt.length > 0 && inhalt.length <= MAX_GROESSE ? erkenneTyp(inhalt) : null;
      if (!typ || !(FOTO_TYPEN as readonly string[]).includes(typ)) throw fehler(MELDUNG_NUR_FOTOS);
      if (!flaecheErlaubt(masseAmInhalt(inhalt), typ === "image/jpeg" ? FOTO_MAX_PIXEL : ORIGINAL_MAX_PIXEL)) {
        throw fehler("Das Bild ist beschädigt oder hat zu viele Bildpunkte.");
      }
      const bild = await bildFuerPdf(inhalt, typ, { kante: FOTO_KANTE, qualitaet: FOTO_QUALITAET, immerNeu: true });
      if (!bild.daten) throw fehler("Das Bild ist beschädigt oder nicht lesbar.");
      fertig.push({ inhalt: bild.daten, hash: sha256(bild.daten) });
    }
    return fertig;
  });
}

/** Legt fertige Fotos in der Transaktion des Aufrufers ab; prüft die Höchstzahlen unter einer Sperre je Schaden. */
export async function legeFotosAbInTx(tx: Tx, schadenId: string, fotos: readonly FertigesFoto[], vomMieter: boolean): Promise<void> {
  if (fotos.length === 0) return;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`schaden-fotos:${schadenId}`}))`;
  const vorhanden = await tx.schadenFoto.aggregate({ where: { schadenId }, _count: true, _max: { reihenfolge: true } });
  if (vorhanden._count + fotos.length > MAX_FOTOS_SCHADEN) throw new RegelFehler(`Höchstens ${MAX_FOTOS_SCHADEN} Fotos je Schaden.`, FOTO_FELD);
  if (vomMieter && (await tx.schadenFoto.count({ where: { schadenId, vomMieter: true } })) + fotos.length > MAX_FOTOS_MIETER) {
    throw new RegelFehler(`Zu einer Meldung gehen höchstens ${MAX_FOTOS_MIETER} Fotos.`, FOTO_FELD);
  }
  let nr = vorhanden._max.reihenfolge ?? 0;
  // Sperren in fester Reihenfolge der Hashes, damit zwei gleichzeitige Uploads sich nicht gegenseitig blockieren.
  for (const hash of [...new Set(fotos.map((f) => f.hash))].sort()) await sperreDatei(tx, hash);
  for (const f of fotos) {
    nr += 1;
    await legeDateiAb(f.inhalt);
    await tx.schadenFoto.create({ data: { schadenId, vomMieter, dateiname: `foto-${nr}.jpg`, mimeTyp: "image/jpeg", groesse: f.inhalt.length, sha256: f.hash, reihenfolge: nr, imEingang: istMieterImage() }, select: { id: true } });
  }
}

/** `arbeit` in einer Transaktion; nach einem Fehler verschwinden abgelegte Dateien, auf die nichts verweist. */
export async function mitFotos<T>(fotos: readonly FertigesFoto[], arbeit: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await db.$transaction(arbeit, { timeout: 20_000 });
  } catch (fehler) {
    for (const hash of new Set(fotos.map((f) => f.hash))) await raeumeDateiAuf(hash);
    throw fehler;
  }
}
