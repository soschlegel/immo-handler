// Zählerstände (Paket „Zähler und Übergabeprotokoll“): je Zähler, Datum und Quelle höchstens ein Stand. Ein Stand,
// der kleiner ist als der letzte frühere, ist erlaubt (Zählertausch, Überlauf), verlangt aber eine Notiz. Stände mit
// Quelle UEBERGABE entstehen nur beim Abschluss eines Übergabeprotokolls und sind unveränderlich. Lesen ab VIEWER,
// Erfassen und Ändern ab EDITOR (mit baseVersion), Löschen als Unterangabe.
//
// Paket „kaution“: Ein Stand kann ein Foto der Ablesung tragen (`dokumentId`, ein Bild als Dokument am Ort des Zählers;
// Hochladen beim Erfassen in ./zaehlerstand-foto.ts). Fehlt `dokumentId` in der Eingabe, bleibt der Verweis, wie er
// ist (abwärtsverträglich für Formulare und REST/MCP); leer entfernt ihn (das Dokument bleibt). Beim Löschen des Stands
// bleibt das Dokument (Verweis SetNull): Es ist ein Nachweis der Ablesung und liegt sichtbar unter den Dokumenten des
// Orts; Dokumente löscht nur, wer dort löschen darf.

import { verweisGewechselt } from "@/lib/dokumente/verweis";
import { datumZuEingabe } from "@/lib/datum";
import { brauchtNotiz, MELDUNG_NIEDRIGER, mitVerbrauch } from "@/lib/zaehler";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt, type OrtRecht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { finanzOrtVon, type FinanzOrt } from "./finanz-ort";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { zaehlerstandSchema, type ZaehlerstandDaten } from "./zaehler-schemata";

const UNBEKANNT = "Diesen Zählerstand gibt es nicht.";
export const MELDUNG_FOTO_FREMD = "Das Foto muss ein Bild (JPEG, PNG oder WebP) unter den Dokumenten am Ort dieses Zählers sein.";
const FOTO_TYPEN = ["image/jpeg", "image/png", "image/webp"];

/** `dokumentId` der Eingabe: undefined = nicht angegeben (bleibt), null = entfernen, sonst die Id. */
export function leseFotoVerweis(eingabe: unknown): string | null | undefined {
  if (!eingabe || typeof eingabe !== "object" || !("dokumentId" in eingabe)) return undefined;
  const w = (eingabe as { dokumentId?: unknown }).dokumentId;
  if (w === null || w === undefined || w === "") return null;
  if (typeof w !== "string" || !/^[A-Za-z0-9_-]{1,50}$/.test(w.trim())) throw new EingabeFehler({ dokumentId: MELDUNG_FOTO_FREMD });
  return w.trim();
}

/** Prüft, dass das Dokument ein Bild am Ort des Zählers ist. */
export async function pruefeFoto(tx: Tx, zaehlerId: string, dokumentId: string): Promise<void> {
  const z = await tx.zaehler.findUnique({ where: { id: zaehlerId }, select: { wohnungId: true, wohnobjektId: true } });
  const dok = z
    ? await tx.dokument.findFirst({
        where: { id: dokumentId, mimeTyp: { in: FOTO_TYPEN }, ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId, wohnungId: null }) },
        select: { id: true },
      })
    : null;
  if (!dok) throw new EingabeFehler({ dokumentId: MELDUNG_FOTO_FREMD });
}
const ZAEHLER_UNBEKANNT = "Diesen Zähler gibt es nicht.";
export const MELDUNG_DOPPELT_STAND = "Für diesen Tag gibt es aus dieser Quelle schon einen Stand.";
export const MELDUNG_UEBERGABE_FEST =
  "Stände aus einer Übergabe gehören zum abgeschlossenen Protokoll und lassen sich nicht ändern oder löschen.";

/** Sperrt den Zähler bis Transaktionsende, damit die Prüfung „niedriger als zuvor“ nicht überholt wird. */
export async function sperreZaehler(tx: Tx, zaehlerId: string): Promise<boolean> {
  const z = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Zaehler" WHERE id = ${zaehlerId} FOR UPDATE`;
  return z.length === 1;
}

/** Eingeschränkte Sicht (Paket „zugang“): Stände folgen dem Ort ihres Zählers. */
async function verlangeZaehler(akteur: Akteur, zaehlerId: string, recht: OrtRecht, meldung404: string) {
  const z = await db.zaehler.findUnique({ where: { id: zaehlerId }, select: { wohnobjektId: true, wohnungId: true } });
  if (!z) throw new NichtGefundenFehler(meldung404);
  await verlangeOrt(akteur, z, recht, meldung404);
}

/** Stände eines Zählers neueste zuerst, mit Verbrauch seit dem vorherigen und Kennzeichnung „niedriger“. */
export async function listeZaehlerstaende(akteur: Akteur, zaehlerId: string) {
  verlangeLesen(akteur);
  const z = await db.zaehler.findUnique({ where: { id: zaehlerId }, select: { id: true } });
  if (!z) throw new NichtGefundenFehler(ZAEHLER_UNBEKANNT);
  await verlangeZaehler(akteur, zaehlerId, "lesen", ZAEHLER_UNBEKANNT);
  const staende = await db.zaehlerstand.findMany({ where: { zaehlerId }, orderBy: [{ datum: "desc" }, { erstelltAm: "desc" }] });
  return mitVerbrauch(staende);
}

export async function holeZaehlerstand(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const s = await db.zaehlerstand.findUnique({ where: { id } });
  if (!s) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeZaehler(akteur, s.zaehlerId, "lesen", UNBEKANNT);
  return s;
}

/** Prüft „niedriger als der letzte frühere → Notiz nötig“ gegen die übrigen Stände des Zählers. */
async function pruefeNotiz(tx: Tx, zaehlerId: string, datum: Date, stand: string, notiz: string | null, ohne?: string) {
  if (notiz) return;
  const andere = await tx.zaehlerstand.findMany({
    where: { zaehlerId, ...(ohne ? { id: { not: ohne } } : {}) },
    select: { datum: true, stand: true },
  });
  if (brauchtNotiz(andere, datum, stand)) throw new EingabeFehler({ notiz: MELDUNG_NIEDRIGER });
}

/** Erfasst einen Stand (Quelle Ablesung, Abrechnung oder manuell). */
export async function legeZaehlerstandAn(akteur: Akteur, zaehlerId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(zaehlerstandSchema, eingabe);
  const foto = leseFotoVerweis(eingabe);
  await verlangeZaehler(akteur, zaehlerId, "aendern", ZAEHLER_UNBEKANNT);
  try {
    return await db.$transaction((tx) => legeZaehlerstandAnInTx(tx, akteur, zaehlerId, daten, foto));
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ datum: MELDUNG_DOPPELT_STAND });
    throw fehler;
  }
}

/** Legt einen geprüften Stand in der Transaktion des Aufrufers an (Rechte prüft der Aufrufer). */
export async function legeZaehlerstandAnInTx(tx: Tx, akteur: Akteur, zaehlerId: string, daten: ZaehlerstandDaten, foto: string | null | undefined) {
  if (!(await sperreZaehler(tx, zaehlerId))) throw new NichtGefundenFehler(ZAEHLER_UNBEKANNT);
  await pruefeNotiz(tx, zaehlerId, daten.datum, daten.stand, daten.notiz);
  if (foto) await pruefeFoto(tx, zaehlerId, foto);
  const s = await tx.zaehlerstand.create({ data: { ...daten, zaehlerId, dokumentId: foto ?? null } });
  await auditEintrag(tx, akteur, "anlegen", "Zaehlerstand", s.id, {
    zaehlerId,
    datum: datumZuEingabe(s.datum),
    stand: daten.stand,
    quelle: s.quelle,
    ...(s.dokumentId ? { dokumentId: s.dokumentId } : {}),
  });
  return s;
}

export async function aendereZaehlerstand(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(zaehlerstandSchema, eingabe);
  const foto = leseFotoVerweis(eingabe);
  try {
    return await db.$transaction((tx) => aendereZaehlerstandInTx(tx, akteur, id, version, daten, foto));
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ datum: MELDUNG_DOPPELT_STAND });
    throw fehler;
  }
}

/** Ändert einen Stand in der Transaktion des Aufrufers (prüft Ort und Recht selbst). */
export async function aendereZaehlerstandInTx(tx: Tx, akteur: Akteur, id: string, version: number, daten: ZaehlerstandDaten, foto: string | null | undefined) {
  const alt = await tx.zaehlerstand.findUnique({ where: { id }, select: { zaehlerId: true, quelle: true, dokumentId: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeZaehler(akteur, alt.zaehlerId, "aendern", UNBEKANNT);
  if (alt.quelle === "UEBERGABE") throw new RegelFehler(MELDUNG_UEBERGABE_FEST);
  await sperreZaehler(tx, alt.zaehlerId);
  await pruefeNotiz(tx, alt.zaehlerId, daten.datum, daten.stand, daten.notiz, id);
  if (verweisGewechselt(foto, alt.dokumentId)) await pruefeFoto(tx, alt.zaehlerId, foto);
  const { count } = await tx.zaehlerstand.updateMany({
    where: { id, version, quelle: { not: "UEBERGABE" } },
    data: { ...daten, ...(foto !== undefined ? { dokumentId: foto } : {}), version: { increment: 1 } },
  });
  await pruefeAktualisiert(count, () => tx.zaehlerstand.findUnique({ where: { id } }), UNBEKANNT);
  await auditEintrag(tx, akteur, "aendern", "Zaehlerstand", id, {
    zaehlerId: alt.zaehlerId,
    datum: datumZuEingabe(daten.datum),
    stand: daten.stand,
    quelle: daten.quelle,
    ...(foto !== undefined ? { dokumentId: foto } : {}),
  });
  return tx.zaehlerstand.findUniqueOrThrow({ where: { id } });
}

/** Löschen als Unterangabe; nie Stände aus einer Übergabe. Liefert den Ort des Zählers. */
export async function loescheZaehlerstand(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const s = await tx.zaehlerstand.findUnique({
      where: { id },
      include: { zaehler: { select: { wohnungId: true, wohnobjektId: true } } },
    });
    if (!s) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, s.zaehler, "aendern", UNBEKANNT);
    if (s.quelle === "UEBERGABE") throw new RegelFehler(MELDUNG_UEBERGABE_FEST);
    await tx.zaehlerstand.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Zaehlerstand", id, {
      zaehlerId: s.zaehlerId,
      datum: datumZuEingabe(s.datum),
      stand: s.stand.toString(),
    });
    return finanzOrtVon(s.zaehler);
  });
}
