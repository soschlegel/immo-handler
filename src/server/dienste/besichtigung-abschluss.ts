// Besichtigung (Paket „kauf3“): Fotos je Bauteil und Abschließen.
//
// Fotos sind gewöhnliche Dokumente der Kategorie FOTO am Wohnobjekt (Upload mit Typ- und Maßprüfung wie beim
// Übergabeprotokoll, `pruefeFoto`); die Besichtigung merkt die Ids je Bauteil (ohne Fremdschlüssel). Abschließen
// überträgt – nach Bestätigung, je Bauteil abwählbar – die Zustände in „Zustand und Sanierung“ und setzt den Status
// des Kandidaten auf „Besichtigt“, wenn er davor liegt (Zu prüfen, Kaufinteresse). Alles in einer Transaktion.

import { z } from "zod";
import { formatiereDatum } from "@/lib/datum";
import { bauteil as bauteilDef, BAUTEIL_KENNUNGEN } from "@/lib/sanierung/bauteile";
import { lesePositionen, MAX_FOTOS_BESICHTIGUNG, uebertragbar } from "@/lib/sanierung/besichtigung";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { kodiereNeu } from "@/server/bild-neu";
import { db } from "@/server/db";
import { verlangeAufnahme } from "@/server/sanierung/aufnahme";
import { MELDUNG_ABGESCHLOSSEN, UNBEKANNT } from "./besichtigungen";
import { legeDokumentAn, loescheDokumentInTx, raeumeDateiAuf, type HochgeladeneDatei } from "./dokumente";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { setzeZustandInTx } from "@/server/sanierung/zustand";
import { pruefeFoto } from "./uebergabe-dateien";

const bauteilSchema = z.enum(BAUTEIL_KENNUNGEN, { error: "Dieses Bauteil gibt es nicht." });

async function ladeEntwurf(akteur: Akteur, id: string) {
  const b = await db.besichtigung.findUnique({ where: { id } });
  if (!b) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: b.wohnobjektId }, "aendern", UNBEKANNT);
  if (b.status !== "ENTWURF") throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
  return b;
}

/** Ändert die Fotos eines Bauteils (bedingt auf die gelesene Version, ein zweiter Versuch bei gleichzeitiger Änderung). */
async function aendereFotos(id: string, bauteil: string, aendern: (ids: string[]) => string[]) {
  for (let versuch = 0; versuch < 3; versuch++) {
    const b = await db.besichtigung.findUnique({ where: { id }, select: { version: true, positionen: true, status: true } });
    if (!b || b.status !== "ENTWURF") throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
    const positionen = lesePositionen(b.positionen).map((p) => (p.bauteil === bauteil ? { ...p, fotoIds: aendern(p.fotoIds) } : p));
    const { count } = await db.besichtigung.updateMany({ where: { id, version: b.version, status: "ENTWURF" }, data: { positionen, version: { increment: 1 } } });
    if (count > 0) return b.version + 1;
  }
  throw new KonfliktFehler();
}

/** Foto zu einem Bauteil (Web-Sitzung ab EDITOR): Dokument FOTO am Objekt, Titel „Besichtigung <Datum> – <Bauteil>“. */
export async function fuegeBesichtigungsFotoHinzu(akteur: Akteur, id: string, bauteil: unknown, datei: HochgeladeneDatei | null) {
  verlangeAufnahme(akteur);
  const kennung = pruefe(bauteilSchema, bauteil);
  const b = await ladeEntwurf(akteur, id);
  if (!datei) throw new EingabeFehler({ datei: "Bitte ein Foto auswählen." });
  const geprueft = pruefeFoto(datei);
  const anzahl = lesePositionen(b.positionen).reduce((a, p) => a + p.fotoIds.length, 0);
  if (anzahl >= MAX_FOTOS_BESICHTIGUNG) throw new RegelFehler(`Höchstens ${MAX_FOTOS_BESICHTIGUNG} Fotos je Besichtigung.`);
  const titel = `Besichtigung ${formatiereDatum(b.datum)} – ${bauteilDef(kennung)?.bezeichnung ?? kennung}`;
  const dok = await legeDokumentAn(
    akteur,
    { kategorie: "FOTO", wohnobjektId: b.wohnobjektId, titel, datum: b.datum.toISOString().slice(0, 10) },
    await kodiereNeu({ name: geprueft.dateiname, inhalt: datei.inhalt }),
    { herkunft: `Besichtigung:${id}` },
  );
  const version = await aendereFotos(id, kennung, (ids) => [...ids, dok.id]);
  return { dokumentId: dok.id, version };
}

/** Entfernt ein Foto der Besichtigung samt Dokument (Unterangabe, Web-Sitzung ab EDITOR). */
export async function entferneBesichtigungsFoto(akteur: Akteur, id: string, dokumentId: string) {
  verlangeUnterangabeLoeschen(akteur);
  verlangeAufnahme(akteur);
  const b = await ladeEntwurf(akteur, id);
  const pos = lesePositionen(b.positionen).find((p) => p.fotoIds.includes(dokumentId));
  if (!pos) throw new NichtGefundenFehler("Dieses Foto gehört nicht zur Besichtigung.");
  const version = await aendereFotos(id, pos.bauteil, (ids) => ids.filter((x) => x !== dokumentId));
  const dok = await db.$transaction(async (tx) => {
    const d = await tx.dokument.findUnique({ where: { id: dokumentId }, select: { wohnobjektId: true, kategorie: true } });
    if (!d || d.wohnobjektId !== b.wohnobjektId || d.kategorie !== "FOTO") return null;
    return loescheDokumentInTx(tx, akteur, dokumentId, { herkunft: `Besichtigung:${id}` });
  });
  if (dok) await raeumeDateiAuf(dok.sha256);
  return { version };
}

const abschlussSchema = z.object({
  /** Bauteile, deren Zustand übertragen wird (abgewählte fehlen) */
  bauteile: z.array(bauteilSchema).max(40),
});

const VOR_BESICHTIGT = ["ZU_PRUEFEN", "KAUFINTERESSE"] as const;

/**
 * Schließt ab: überträgt die gewählten Zustände (nur geänderte, nicht „unbekannt“) nach „Zustand und Sanierung“,
 * setzt den Kandidaten auf „Besichtigt“, wenn er davor liegt. Danach unveränderlich.
 */
export async function schliesseBesichtigungAb(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeAufnahme(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(abschlussSchema, eingabe);
  const b = await ladeEntwurf(akteur, id);
  return db.$transaction(async (tx) => {
    const bisher = await tx.bauteilZustand.findMany({ where: { wohnobjektId: b.wohnobjektId }, select: { bauteil: true, zustand: true, version: true } });
    const stand = new Map(bisher.map((z) => [z.bauteil, z.zustand as string]));
    const versionen = new Map(bisher.map((z) => [z.bauteil, z.version]));
    const gewaehlt = uebertragbar(lesePositionen(b.positionen), stand).filter((p) => d.bauteile.includes(p.bauteil));
    for (const p of gewaehlt) {
      await setzeZustandInTx(tx, akteur, b.wohnobjektId, p.bauteil, versionen.get(p.bauteil) ?? 0, { zustand: p.zustand }, { herkunft: `Besichtigung:${id}` });
    }
    const { count } = await tx.besichtigung.updateMany({
      where: { id, version, status: "ENTWURF" },
      data: { status: "ABGESCHLOSSEN", abgeschlossenAm: new Date(), abgeschlossenVonId: akteur.nutzer.id, uebertragen: gewaehlt.map((p) => p.bauteil), version: { increment: 1 } },
    });
    if (count === 0) throw new KonfliktFehler();
    const status = await tx.wohnobjekt.updateMany({ where: { id: b.wohnobjektId, status: { in: [...VOR_BESICHTIGT] } }, data: { status: "BESICHTIGT", version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "abschliessen", "Besichtigung", id, {
      wohnobjektId: b.wohnobjektId,
      uebertragen: gewaehlt.map((p) => p.bauteil).join(","),
      ...(status.count > 0 ? { status: "BESICHTIGT" } : {}),
    });
    return { wohnobjektId: b.wohnobjektId, uebertragen: gewaehlt.length, statusGesetzt: status.count > 0 };
  });
}
