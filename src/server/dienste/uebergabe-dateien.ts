// Fotos und Unterschriften eines Übergabeprotokolls. Dateien liegen inhaltsadressiert in der Ablage (speicher.ts) ohne
// Dokument-Zeile; geprüft wird am Inhalt (nur JPEG, PNG, WebP; Foto höchstens 25 MB, höchstens 40 Fotos je Protokoll;
// Unterschrift nur PNG). Ändern nur am Entwurf ab EDITOR: Fotos hinzufügen auch mit Schreib-Key (Upload über MCP bzw.
// REST), Fotos entfernen und Unterschreiben nur über die Web-Sitzung; jede Änderung setzt vorhandene Unterschriften
// zurück. Auslieferung ab VIEWER (Verwaltung); Mieter: mieterportal-uebergaben.ts.

import { MAX_FOTO_GROESSE, MAX_FOTOS, MAX_UNTERSCHRIFT_GROESSE } from "@/lib/uebergabe";
import { flaecheErlaubt, masseAmInhalt, UNTERSCHRIFT_MAX_KANTE, UNTERSCHRIFT_MAX_PIXEL } from "@/server/bildmasse";
import { pruefeFotoMasse } from "@/server/foto-masse";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import {
  bereinigeDateiname,
  dateiVorhanden,
  erkenneTyp,
  legeDateiAb,
  leseAbgelegteDatei,
  pruefeDatei,
  sha256,
} from "@/server/speicher";
import { raeumeDateiAuf, sperreDatei, type HochgeladeneDatei } from "./dokumente";
import { pruefe, pruefeVersion } from "./gemeinsam";
import {
  entwurfZumAendern,
  MELDUNG_ABGESCHLOSSEN,
  raeumeDateienAuf,
  UNBEKANNT_PROTOKOLL,
  unterschriftenZuruecksetzen,
  verlangeAufnahme,
  verlangeEntwurfBearbeiten,
  verlangeProtokollOrt,
} from "./uebergabe-gemeinsam";
import { fotoAngabenSchema, leseRaeume, unterschriftSchema } from "./uebergabe-schemata";

const FOTO_UNBEKANNT = "Dieses Foto gibt es nicht.";
const BILD_TYPEN = ["image/jpeg", "image/png", "image/webp"] as const;
const ENDUNG: Record<(typeof BILD_TYPEN)[number], string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MELDUNG_NUR_FOTOS = "Nur Fotos als JPEG, PNG oder WebP sind erlaubt.";

export type Rolle = "vermieter" | "mieter";

/** Prüft ein Foto am Inhalt; ohne Endung im Namen wird die passende ergänzt (manche Kameras liefern keine). */
export function pruefeFoto(datei: HochgeladeneDatei): { mimeTyp: string; dateiname: string } {
  if (datei.inhalt.length === 0) throw new EingabeFehler({ datei: "Bitte ein Foto auswählen." });
  if (datei.inhalt.length > MAX_FOTO_GROESSE) throw new EingabeFehler({ datei: "Das Foto ist größer als 25 MB." });
  const typ = erkenneTyp(datei.inhalt);
  if (!typ || !(BILD_TYPEN as readonly string[]).includes(typ)) throw new EingabeFehler({ datei: MELDUNG_NUR_FOTOS });
  const roh = bereinigeDateiname(datei.name || "foto");
  const name = /\.[A-Za-z0-9]{1,5}$/.test(roh) ? roh : `${roh}.${ENDUNG[typ as (typeof BILD_TYPEN)[number]]}`;
  const geprueft = pruefeDatei(datei.inhalt, name);
  if (!geprueft.ok) throw new EingabeFehler({ datei: geprueft.meldung });
  pruefeFotoMasse(datei.inhalt);
  return { mimeTyp: geprueft.mimeTyp, dateiname: name };
}

/**
 * Prüft vorab, ob ein Foto an diesen Entwurf darf (Upload-Adresse über MCP): Entwurf vorhanden und nicht abgeschlossen,
 * Raum vorhanden, Platz für ein weiteres Foto, Dateiname mit Bild-Endung. Liefert die geprüften Angaben.
 */
export async function pruefeFotoZiel(akteur: Akteur, protokollId: string, angaben: unknown, dateiname: string) {
  verlangeEntwurfBearbeiten(akteur);
  await verlangeProtokollOrt(akteur, protokollId, "aendern");
  const a = pruefe(fotoAngabenSchema, angaben);
  if (!/\.(jpe?g|png|webp)$/i.test(dateiname)) throw new EingabeFehler({ dateiname: MELDUNG_NUR_FOTOS });
  const p = await db.uebergabeprotokoll.findUnique({ where: { id: protokollId }, select: { status: true, raeume: true } });
  if (!p) throw new NichtGefundenFehler(UNBEKANNT_PROTOKOLL);
  if (p.status !== "ENTWURF") throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
  if (a.raumIndex !== null && a.raumIndex >= leseRaeume(p.raeume).length) {
    throw new EingabeFehler({ raumIndex: "Diesen Raum gibt es im Protokoll nicht." });
  }
  const anzahl = await db.protokollFoto.count({ where: { protokollId } });
  if (anzahl >= MAX_FOTOS) throw new RegelFehler(`Höchstens ${MAX_FOTOS} Fotos je Protokoll.`);
  return a;
}

/**
 * Fügt einem Entwurf ein Foto hinzu (einem Raum oder allgemein). Ab EDITOR, auch mit Schreib-Key. Liefert Foto und
 * neue Version des Protokolls. `herkunft` (z. B. via MCP) steht im AuditLog.
 */
export async function fuegeUebergabeFotoHinzu(
  akteur: Akteur,
  protokollId: string,
  datei: HochgeladeneDatei | null,
  angaben: unknown,
  herkunft?: Record<string, string>,
) {
  verlangeEntwurfBearbeiten(akteur);
  await verlangeProtokollOrt(akteur, protokollId, "aendern");
  const a = pruefe(fotoAngabenSchema, angaben);
  if (!datei) throw new EingabeFehler({ datei: "Bitte ein Foto auswählen." });
  const { mimeTyp, dateiname } = pruefeFoto(datei);
  const hash = sha256(datei.inhalt);
  let alte: string[] = [];
  try {
    const ergebnis = await db.$transaction(async (tx) => {
      const p = await entwurfZumAendern(tx, protokollId);
      if (a.raumIndex !== null && a.raumIndex >= leseRaeume(p.raeume).length) {
        throw new EingabeFehler({ raumIndex: "Diesen Raum gibt es im Protokoll nicht." });
      }
      const anzahl = await tx.protokollFoto.count({ where: { protokollId } });
      if (anzahl >= MAX_FOTOS) throw new RegelFehler(`Höchstens ${MAX_FOTOS} Fotos je Protokoll.`);
      const letzte = await tx.protokollFoto.aggregate({ where: { protokollId }, _max: { reihenfolge: true } });
      await sperreDatei(tx, hash);
      await legeDateiAb(datei.inhalt);
      const foto = await tx.protokollFoto.create({
        data: {
          protokollId,
          raumIndex: a.raumIndex,
          beschriftung: a.beschriftung,
          dateiname,
          mimeTyp,
          groesse: datei.inhalt.length,
          sha256: hash,
          reihenfolge: (letzte._max.reihenfolge ?? 0) + 1,
        },
        select: { id: true, raumIndex: true, beschriftung: true, dateiname: true, mimeTyp: true, groesse: true },
      });
      const reset = unterschriftenZuruecksetzen(p);
      alte = reset.alte;
      const { version } = await tx.uebergabeprotokoll.update({
        where: { id: protokollId },
        data: { ...reset.felder, version: { increment: 1 } },
        select: { version: true },
      });
      await auditEintrag(tx, akteur, "foto-hinzufuegen", "Uebergabeprotokoll", protokollId, {
        fotoId: foto.id,
        dateiname,
        groesse: datei.inhalt.length,
        raumIndex: a.raumIndex,
        ...(reset.alte.length > 0 ? { unterschriftenZurueckgesetzt: true } : {}),
        ...(herkunft ?? {}),
      });
      return { foto, version, unterschriftenZurueckgesetzt: reset.alte.length > 0 };
    });
    await raeumeDateienAuf(alte);
    return ergebnis;
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}

/** Entfernt ein Foto eines Entwurfs; die Datei verschwindet, wenn niemand sonst auf sie verweist. */
export async function entferneUebergabeFoto(akteur: Akteur, fotoId: string) {
  verlangeAufnahme(akteur);
  const vorab = await db.protokollFoto.findUnique({ where: { id: fotoId }, select: { protokollId: true } });
  if (!vorab) throw new NichtGefundenFehler(FOTO_UNBEKANNT);
  await verlangeProtokollOrt(akteur, vorab.protokollId, "aendern");
  const ergebnis = await db.$transaction(async (tx) => {
    const f = await tx.protokollFoto.findUnique({ where: { id: fotoId }, select: { protokollId: true, sha256: true, dateiname: true } });
    if (!f) throw new NichtGefundenFehler(FOTO_UNBEKANNT);
    const p = await entwurfZumAendern(tx, f.protokollId);
    await tx.protokollFoto.delete({ where: { id: fotoId } });
    const reset = unterschriftenZuruecksetzen(p);
    const { version } = await tx.uebergabeprotokoll.update({
      where: { id: f.protokollId },
      data: { ...reset.felder, version: { increment: 1 } },
      select: { version: true },
    });
    await auditEintrag(tx, akteur, "foto-entfernen", "Uebergabeprotokoll", f.protokollId, { fotoId, dateiname: f.dateiname });
    return { version, protokollId: f.protokollId, hashes: [f.sha256, ...reset.alte], unterschriftenZurueckgesetzt: reset.alte.length > 0 };
  });
  await raeumeDateienAuf(ergebnis.hashes);
  return { version: ergebnis.version, protokollId: ergebnis.protokollId, unterschriftenZurueckgesetzt: ergebnis.unterschriftenZurueckgesetzt };
}

/** PNG aus einer Data-URL des Zeichenfelds; geprüft am Inhalt. */
function leseUnterschriftBild(bild: string): Uint8Array {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(bild.trim());
  const inhalt = m ? new Uint8Array(Buffer.from(m[1], "base64")) : new Uint8Array();
  if (inhalt.length === 0 || erkenneTyp(inhalt) !== "image/png") {
    throw new EingabeFehler({ bild: "Die Unterschrift muss ein PNG-Bild aus dem Zeichenfeld sein." });
  }
  if (inhalt.length > MAX_UNTERSCHRIFT_GROESSE) throw new EingabeFehler({ bild: "Die Unterschrift ist zu groß." });
  // Maße aus dem Dateikopf (Paket „sicher“): ein kleines PNG kann riesige Maße angeben.
  if (!flaecheErlaubt(masseAmInhalt(inhalt), UNTERSCHRIFT_MAX_PIXEL, UNTERSCHRIFT_MAX_KANTE)) {
    throw new EingabeFehler({ bild: "Die Unterschrift ist zu groß. Bitte im Zeichenfeld neu unterschreiben." });
  }
  return inhalt;
}

/**
 * Setzt die Unterschrift von Vermieter bzw. Mieter mit Namen: `bild` als PNG-Data-URL setzt sie, `null` entfernt sie,
 * ohne `bild` ändert sich nur der Name. Das Bild steht nie im AuditLog. Liefert die neue Version.
 */
export async function setzeUnterschrift(akteur: Akteur, protokollId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeAufnahme(akteur);
  await verlangeProtokollOrt(akteur, protokollId, "aendern");
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(unterschriftSchema, eingabe);
  const inhalt = daten.bild ? leseUnterschriftBild(daten.bild) : null;
  if (inhalt && !daten.name) throw new EingabeFehler({ name: "Bitte den Namen der unterschreibenden Person angeben." });
  const hash = inhalt ? sha256(inhalt) : null;
  try {
    const ergebnis = await db.$transaction(async (tx) => {
      const p = await entwurfZumAendern(tx, protokollId, version);
      if (hash && inhalt) {
        await sperreDatei(tx, hash);
        await legeDateiAb(inhalt);
      }
      const vermieter = daten.rolle === "vermieter";
      const alt = vermieter ? p.unterschriftVermieterSha : p.unterschriftMieterSha;
      const nurName = daten.bild === undefined;
      if (nurName && alt && !daten.name) throw new EingabeFehler({ name: "Bitte den Namen der unterschreibenden Person angeben." });
      const sha = nurName ? alt : hash;
      const neu = await tx.uebergabeprotokoll.update({
        where: { id: protokollId },
        data: {
          ...(vermieter
            ? { unterschriftVermieterSha: sha, unterschriftVermieterName: daten.name }
            : { unterschriftMieterSha: sha, unterschriftMieterName: daten.name }),
          version: { increment: 1 },
        },
        select: { version: true },
      });
      const aktion = nurName ? "unterschrift-name" : hash ? "unterschreiben" : "unterschrift-entfernen";
      await auditEintrag(tx, akteur, aktion, "Uebergabeprotokoll", protokollId, {
        rolle: daten.rolle,
        name: daten.name,
      });
      return { version: neu.version, alt: nurName ? null : alt };
    });
    if (ergebnis.alt && ergebnis.alt !== hash) await raeumeDateiAuf(ergebnis.alt);
    return { version: ergebnis.version };
  } catch (fehler) {
    if (hash) await raeumeDateiAuf(hash);
    throw fehler;
  }
}

async function lese(sha: string, mimeTyp: string, dateiname: string) {
  if (!(await dateiVorhanden(sha))) throw new NichtGefundenFehler("Die Datei fehlt in der Ablage.");
  return { inhalt: await leseAbgelegteDatei(sha), mimeTyp, dateiname };
}

/** Prüfung vor jedem Abruf (Verwaltung, ab VIEWER): Das Foto muss zum Protokoll gehören. Name und Typ für die Dateiansicht, ohne Inhalt und ohne Eintrag im AuditLog. */
export async function uebergabeFotoAngaben(akteur: Akteur, protokollId: string, fotoId: string) {
  verlangeLesen(akteur);
  await verlangeProtokollOrt(akteur, protokollId, "lesen");
  const f = await db.protokollFoto.findFirst({ where: { id: fotoId, protokollId }, select: { sha256: true, mimeTyp: true, dateiname: true } });
  if (!f) throw new NichtGefundenFehler(FOTO_UNBEKANNT);
  return f;
}

/** Datei eines Protokollfotos. */
export async function ladeUebergabeFoto(akteur: Akteur, protokollId: string, fotoId: string) {
  const f = await uebergabeFotoAngaben(akteur, protokollId, fotoId);
  return lese(f.sha256, f.mimeTyp, f.dateiname);
}

/** Unterschrift eines Protokolls als PNG (Verwaltung, ab VIEWER). */
export async function ladeUebergabeUnterschrift(akteur: Akteur, protokollId: string, rolle: string) {
  verlangeLesen(akteur);
  if (rolle !== "vermieter" && rolle !== "mieter") throw new NichtGefundenFehler(UNBEKANNT_PROTOKOLL);
  await verlangeProtokollOrt(akteur, protokollId, "lesen");
  const p = await db.uebergabeprotokoll.findUnique({
    where: { id: protokollId },
    select: { unterschriftVermieterSha: true, unterschriftMieterSha: true },
  });
  const sha = rolle === "vermieter" ? p?.unterschriftVermieterSha : p?.unterschriftMieterSha;
  if (!sha) throw new NichtGefundenFehler("Es gibt (noch) keine Unterschrift.");
  return lese(sha, "image/png", `unterschrift-${rolle}.png`);
}

/** Ausliefern für den Mieter-Bereich (Filter prüft der Aufrufer). */
export const leseProtokollDatei = lese;
