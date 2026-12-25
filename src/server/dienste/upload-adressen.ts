// Hochladen über Schnittstellen (Paket „MCP-Upload“, Muster Digital Brain `request_file_upload`):
//
// - `legeHochgeladeneDateiAb`: eine Datei mit Ziel als Dokument (über `legeDokumentAn`, dieselben Prüfungen wie der
//   normale Upload) oder ohne Ziel in den Eingang der Person, der der Key gehört (über `legeInEingangAb`).
// - `legeUploadAdresseAn`: einmalige, kurzlebige Upload-Adresse für einen KI-Assistenten mit Shell. Nur API-Keys mit
//   Schreibrecht. Ziel und Metadaten werden SOFORT geprüft und gespeichert; das Token (32 Zufallsbytes) steht nur als
//   SHA-256 in der Datenbank, nie im AuditLog.
// - `loeseUploadAdresseEin`: die Route PUT /api/mcp/upload/<token>. Das Token ist die einzige Berechtigung. Atomar
//   als benutzt markiert (genau ein Aufruf gewinnt), dann der Akteur aus dem Key der Anforderung NEU aufgebaut
//   (widerrufen, abgelaufen, herabgestuft → Absage) und über `legeHochgeladeneDateiAb` gespeichert. Ein eingelöstes
//   Token ist verbraucht, auch wenn das Speichern scheitert. Unbekannt, abgelaufen, benutzt: immer dieselbe Absage.
// - Ziel „Foto am Übergabeprotokoll“ (Paket „Protokoll über MCP“): `uebergabeprotokollId` (Entwurf), optional
//   `raumIndex` und `beschriftung`; gespeichert über `fuegeUebergabeFotoHinzu` mit den Prüfungen und Grenzen für
//   Protokoll-Fotos (nur JPEG/PNG/WebP, 25 MB, 40 je Protokoll). Nicht zusammen mit einem Dokument-Ziel.

import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { MAX_OFFENE_EINTRAEGE } from "@/lib/eingang";
import { hatOrtAngabe, ORT_FELD } from "@/lib/dokument-ort";
import { istUploadToken, MAX_OFFENE_UPLOAD_ADRESSEN, UPLOAD_GUELTIG_MINUTEN } from "@/lib/upload-adresse";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { kodiereNeu } from "@/server/bild-neu";
import { db } from "@/server/db";
import { bereinigeDateiname, endungErlaubt, MAX_GROESSE } from "@/server/speicher";
import { akteurAusApiKeyId } from "./api-keys";
import { legeDokumentAn, pruefeDokumentZiel, pruefeNeuesDokument, verlangeZielOrt, type HochgeladeneDatei } from "./dokumente";
import { holeEingang, legeInEingangAb } from "./eingang";
import { pruefe } from "./gemeinsam";
import { fuegeUebergabeFotoHinzu, pruefeFotoZiel } from "./uebergabe-dateien";

/**
 * Unbekannt, abgelaufen, schon benutzt oder Key nicht mehr gültig – bewusst EINE Absage ohne Grund (404), damit die
 * Route nichts über fremde Adressen verrät.
 */
export class UploadAdresseUnbekanntFehler extends NichtGefundenFehler {
  constructor() {
    super("Diese Upload-Adresse ist unbekannt, abgelaufen oder schon benutzt. Bitte über den Assistenten eine neue anfordern.");
  }
}

const META_OHNE_ZIEL = "Ohne Ziel kommt die Datei in den Eingang; Kategorie, Datum, Notiz und Rolle erst beim Zuordnen angeben.";
const META_FELDER = ["titel", "kategorie", "datum", "notiz", "abrechnungsRolle"] as const;

function alsObjekt(eingabe: unknown): Record<string, unknown> {
  return typeof eingabe === "object" && eingabe !== null && !Array.isArray(eingabe) ? (eingabe as Record<string, unknown>) : {};
}

/** Ohne Ziel ist nur ein Titel erlaubt (er steht am Eintrag im Eingang). */
function verbieteMetaOhneZiel(roh: Record<string, unknown>) {
  const zuviel = ["kategorie", "datum", "notiz", "abrechnungsRolle", "fuerMieter"].filter((f) => roh[f] !== undefined && roh[f] !== null && roh[f] !== "");
  if (zuviel.length > 0) throw new EingabeFehler(Object.fromEntries(zuviel.map((f) => [f, META_OHNE_ZIEL])), META_OHNE_ZIEL);
}

export type UploadErgebnis =
  | { ziel: "dokument"; dokument: Awaited<ReturnType<typeof legeDokumentAn>> }
  | { ziel: "eingang"; eingang: Awaited<ReturnType<typeof holeEingang>> }
  | { ziel: "protokollfoto"; protokollId: string; foto: Awaited<ReturnType<typeof fuegeUebergabeFotoHinzu>>["foto"]; version: number };

const FOTO_FELDER = ["raumIndex", "beschriftung"] as const;
const MELDUNG_FOTO_ZIEL = "Ein Foto am Übergabeprotokoll hat kein weiteres Ziel; Kategorie, Datum und Notiz gibt es dort nicht.";

/** Ziel „Foto am Übergabeprotokoll“? Dann darf kein Dokument-Ziel und keine Dokument-Angabe dabei sein. */
function fotoZiel(roh: Record<string, unknown>): string | null {
  const id = roh.uebergabeprotokollId;
  if (id === undefined || id === null || id === "") {
    const zuviel = FOTO_FELDER.filter((f) => roh[f] !== undefined && roh[f] !== null && roh[f] !== "");
    if (zuviel.length > 0) {
      const m = "raumIndex und beschriftung gibt es nur zusammen mit uebergabeprotokollId.";
      throw new EingabeFehler(Object.fromEntries(zuviel.map((f) => [f, m])), m);
    }
    return null;
  }
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,50}$/.test(id)) throw new EingabeFehler({ uebergabeprotokollId: "Unbekanntes Übergabeprotokoll." });
  const zuviel = [...META_FELDER, "fuerMieter"].filter((f) => roh[f] !== undefined && roh[f] !== null && roh[f] !== "");
  if (hatOrtAngabe(roh) || zuviel.length > 0) {
    throw new EingabeFehler(Object.fromEntries((zuviel.length ? zuviel : ["uebergabeprotokollId"]).map((f) => [f, MELDUNG_FOTO_ZIEL])), MELDUNG_FOTO_ZIEL);
  }
  return id;
}

/**
 * Legt eine hochgeladene Datei ab: mit Ort (`wohnobjektId`, `wohnungId`, `mietverhaeltnisId` oder `abrechnungId`)
 * als Dokument dort, sonst im eigenen Eingang. Ab EDITOR (Sitzung oder Schreib-Key). Unpassende Dateien → 400.
 */
export async function legeHochgeladeneDateiAb(
  akteur: Akteur,
  eingabe: unknown,
  datei: HochgeladeneDatei,
  herkunft?: Record<string, string>,
): Promise<UploadErgebnis> {
  verlangeSchreiben(akteur);
  const roh = alsObjekt(eingabe);
  const protokollId = fotoZiel(roh);
  if (protokollId) {
    const angaben = Object.fromEntries(FOTO_FELDER.map((f) => [f, roh[f]]));
    const r = await fuegeUebergabeFotoHinzu(akteur, protokollId, datei, angaben, herkunft);
    return { ziel: "protokollfoto", protokollId, foto: r.foto, version: r.version };
  }
  if (hatOrtAngabe(roh)) {
    await verlangeZielOrt(akteur, pruefeNeuesDokument(roh).ort); // vor dem Neu-Kodieren
    return { ziel: "dokument", dokument: await legeDokumentAn(akteur, roh, await kodiereNeu(datei, { pixelBehalten: roh.kategorie === "GRUNDRISS" }), herkunft) };
  }
  verbieteMetaOhneZiel(roh);
  const { angelegt, abgelehnt } = await legeInEingangAb(akteur, [datei], { titel: roh.titel, herkunft });
  if (angelegt.length !== 1) throw new EingabeFehler({ datei: abgelehnt[0]?.meldung ?? "Die Datei wurde nicht angenommen." });
  return { ziel: "eingang", eingang: await holeEingang(akteur, angelegt[0]) };
}

const anforderungSchema = z.object({
  dateiname: z
    .string({ error: "Bitte den Dateinamen mit Endung angeben, z. B. „Rechnung.pdf“." })
    .trim()
    .min(1, "Bitte den Dateinamen mit Endung angeben, z. B. „Rechnung.pdf“.")
    .max(200, "Höchstens 200 Zeichen.")
    .refine(endungErlaubt, "Erlaubt sind PDF, JPEG, PNG, WebP, TIFF und Text (Endung .pdf, .jpg, .png, .webp, .tif, .txt, .md …)."),
});

function tokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Stellt eine Upload-Adresse aus (nur API-Key mit Schreibrecht). `eingabe`: `dateiname` (mit Endung; der Inhalt muss
 * später dazu passen) und optional das Ziel wie beim Upload. Liefert das Token genau dieses eine Mal.
 */
export async function legeUploadAdresseAn(akteur: Akteur, eingabe: unknown, jetzt: Date = new Date()) {
  if (akteur.art !== "key") throw new VerbotenFehler("Upload-Adressen gibt es nur für API-Keys (MCP).");
  verlangeSchreiben(akteur);
  const roh = alsObjekt(eingabe);
  const dateiname = bereinigeDateiname(pruefe(anforderungSchema, roh).dateiname);

  // Ziel jetzt prüfen, damit der Assistent Fehler vor dem Hochladen erfährt; gespeichert werden nur bekannte Felder.
  let ziel: Record<string, string | number>;
  let zielText: string;
  const protokollId = fotoZiel(roh);
  if (protokollId) {
    const a = await pruefeFotoZiel(akteur, protokollId, Object.fromEntries(FOTO_FELDER.map((f) => [f, roh[f]])), dateiname);
    ziel = { uebergabeprotokollId: protokollId };
    if (a.raumIndex !== null) ziel.raumIndex = a.raumIndex;
    if (a.beschriftung) ziel.beschriftung = a.beschriftung;
    zielText = `uebergabeprotokoll:${protokollId}${a.raumIndex !== null ? `:raum ${a.raumIndex}` : ""}`;
  } else if (hatOrtAngabe(roh)) {
    const { ort } = await pruefeDokumentZiel(akteur, roh);
    ziel = { [ORT_FELD[ort.art]]: ort.id };
    for (const f of META_FELDER) if (typeof roh[f] === "string" && roh[f] !== "") ziel[f] = roh[f] as string;
    zielText = `${ort.art}:${ort.id}`;
  } else {
    verbieteMetaOhneZiel(roh);
    ziel = typeof roh.titel === "string" && roh.titel.trim() ? { titel: roh.titel.trim().slice(0, 200) } : {};
    zielText = "eingang";
    const offen = await db.eingangsDatei.count({ where: { nutzerId: akteur.nutzer.id } });
    if (offen >= MAX_OFFENE_EINTRAEGE) {
      throw new RegelFehler(`Im Eingang liegen schon ${offen} Einträge (höchstens ${MAX_OFFENE_EINTRAEGE}). Bitte erst zuordnen.`);
    }
  }

  const key = await db.apiKey.findUnique({ where: { praefix: akteur.keyPraefix }, select: { id: true } });
  if (!key) throw new VerbotenFehler();
  const token = randomBytes(32).toString("base64url");
  const laeuftAbAm = new Date(jetzt.getTime() + UPLOAD_GUELTIG_MINUTEN * 60_000);

  const adresse = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`upload-adresse:${akteur.nutzer.id}`}))`;
    // Aufräumen beim nächsten Aufruf: abgelaufene Adressen (benutzt oder nicht) aller Personen entfernen.
    await tx.uploadAdresse.deleteMany({ where: { laeuftAbAm: { lt: jetzt } } });
    const offen = await tx.uploadAdresse.count({ where: { nutzerId: akteur.nutzer.id, benutztAm: null } });
    if (offen >= MAX_OFFENE_UPLOAD_ADRESSEN) {
      throw new RegelFehler(`Höchstens ${MAX_OFFENE_UPLOAD_ADRESSEN} offene Upload-Adressen je Person. Bitte vorhandene benutzen oder ${UPLOAD_GUELTIG_MINUTEN} Minuten warten.`);
    }
    const a = await tx.uploadAdresse.create({
      data: { tokenHash: tokenHash(token), nutzerId: akteur.nutzer.id, apiKeyId: key.id, dateiname, ziel, laeuftAbAm },
      select: { id: true },
    });
    await auditEintrag(tx, akteur, "upload-adresse-anlegen", "UploadAdresse", a.id, {
      dateiname,
      ziel: zielText,
      laeuftAbAm: laeuftAbAm.toISOString(),
    });
    return a;
  });
  return { token, id: adresse.id, dateiname, ziel: zielText, laeuftAbAm, maxBytes: MAX_GROESSE };
}

/**
 * Löst eine Upload-Adresse ein (Route PUT /api/mcp/upload/<token>, ohne Sitzung und ohne Bearer). `lese` liefert den
 * Rumpf (begrenzt); er wird erst gelesen, wenn das Token gilt. Wirft `UploadAdresseUnbekanntFehler` und die Fehler
 * von `legeHochgeladeneDateiAb` (Typ, Größe, Ziel inzwischen weg, Eingang voll).
 */
export async function loeseUploadAdresseEin(
  token: string,
  lese: () => Promise<Uint8Array>,
  jetzt: Date = new Date(),
): Promise<UploadErgebnis> {
  if (!istUploadToken(token)) throw new UploadAdresseUnbekanntFehler();
  const hash = tokenHash(token);
  const { count } = await db.uploadAdresse.updateMany({
    where: { tokenHash: hash, benutztAm: null, laeuftAbAm: { gt: jetzt } },
    data: { benutztAm: jetzt },
  });
  if (count !== 1) throw new UploadAdresseUnbekanntFehler();
  const adresse = await db.uploadAdresse.findUnique({ where: { tokenHash: hash } });
  if (!adresse) throw new UploadAdresseUnbekanntFehler();
  const akteur = await akteurAusApiKeyId(adresse.apiKeyId, jetzt);
  if (!akteur || akteur.nutzer.id !== adresse.nutzerId) throw new UploadAdresseUnbekanntFehler();
  const inhalt = await lese();
  return legeHochgeladeneDateiAb(akteur, alsObjekt(adresse.ziel), { name: adresse.dateiname, inhalt }, {
    via: "upload-adresse",
    uploadAdresse: adresse.id,
  });
}
