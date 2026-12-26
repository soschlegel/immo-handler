// Wissen (Paket „wissen“): mitgelieferte Artikel (Dateien, src/lib/wissen/artikel) und eigene Notizen in der Datenbank.
//
// Rechte:
// | | lesen | anlegen, ändern | löschen |
// |---|---|---|---|
// | Artikel | alle Personen der Verwaltung, jeder Key | – | – |
// | Notizen | alle Personen der Verwaltung, jeder Key | ab Bearbeiter, uneingeschränkt | ebenso, nur Web-Oberfläche |
//
// Notizen haben keinen Ort: Jede Person der Verwaltung liest sie, auch mit eingeschränkter Sicht. Schreiben dürfen deshalb nur
// Personen, die alles sehen – sonst legte jemand mit Zugriff auf ein Objekt Texte für alle ab oder änderte fremde. Mieter sehen nichts.
// Das AuditLog nennt Artikel und geänderte Felder, nie Titel oder Text.

import { z } from "zod";
import { WISSEN_ARTIKEL } from "@/lib/wissen/artikel";
import { WISSEN_THEMEN, type WissenArtikel } from "@/lib/wissen/typ";
import { findeArtikel } from "@/lib/wissen/wissen";
import type { Prisma } from "@/generated/prisma/client";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { istEingeschraenkt, verlangeUneingeschraenkt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumOpt, pflichtText } from "./schemata";

const NOTIZ_UNBEKANNT = "Diese Notiz gibt es nicht.";
const ARTIKEL_UNBEKANNT = "Diesen Artikel gibt es nicht.";
const MAX_NOTIZ = 20_000;

const notizSchema = z.object({
  artikelId: z
    .string()
    .max(100)
    .nullish()
    .transform((w) => w?.trim() || null),
  titel: pflichtText("Bitte einen Titel angeben."),
  text: pflichtText("Bitte einen Text eingeben.", MAX_NOTIZ),
  pruefenAm: datumOpt(),
});

export interface ArtikelFilter {
  thema?: string;
}

export async function listeWissenArtikel(akteur: Akteur, filter: ArtikelFilter = {}): Promise<WissenArtikel[]> {
  verlangeLesen(akteur);
  const { thema } = filter;
  if (thema && !WISSEN_THEMEN.some((t) => t.id === thema)) {
    const meldung = `Unbekanntes Thema. Möglich: ${WISSEN_THEMEN.map((t) => t.id).join(", ")}.`;
    throw new EingabeFehler({ thema: meldung }, meldung);
  }
  return WISSEN_ARTIKEL.filter((a) => !thema || a.thema === thema);
}

export async function holeWissenArtikel(akteur: Akteur, id: string): Promise<WissenArtikel> {
  verlangeLesen(akteur);
  const artikel = findeArtikel(id);
  if (!artikel) throw new NichtGefundenFehler(ARTIKEL_UNBEKANNT);
  return artikel;
}

/** Darf die Person Notizen anlegen und ändern? Für die Knöpfe; der Dienst prüft beim Schreiben selbst. */
export function darfWissenNotizen(akteur: Akteur): boolean {
  return darfSchreiben(akteur) && !istEingeschraenkt(akteur);
}

export interface NotizFilter {
  /** Notizen dieses Artikels */
  artikelId?: string;
  /** nur Notizen ohne Artikel, auch solche entfallener Artikel */
  sonstige?: boolean;
}

/** Notizen ohne Artikel oder mit einem, den es nicht mehr gibt. */
const SONSTIGE: Prisma.WissenNotizWhereInput = { OR: [{ artikelId: null }, { artikelId: { notIn: WISSEN_ARTIKEL.map((a) => a.id) } }] };

const MIT_VERFASSER = { erstelltVon: { select: { name: true, email: true } } } as const;

/** Notizen nach Titel; ohne Filter alle. */
export async function listeWissenNotizen(akteur: Akteur, filter: NotizFilter = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  const where: Prisma.WissenNotizWhereInput = { AND: [filter.artikelId ? { artikelId: filter.artikelId } : {}, filter.sonstige ? SONSTIGE : {}] };
  await zaehleFuerBlatt(blatt, () => db.wissenNotiz.count({ where }));
  return db.wissenNotiz.findMany({ where, orderBy: [{ titel: "asc" }, { id: "asc" }], ...blattAbfrage(blatt), include: MIT_VERFASSER });
}

export async function holeWissenNotiz(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const notiz = await db.wissenNotiz.findUnique({ where: { id }, include: MIT_VERFASSER });
  if (!notiz) throw new NichtGefundenFehler(NOTIZ_UNBEKANNT);
  return notiz;
}

export type WissenNotizAnsicht = Awaited<ReturnType<typeof holeWissenNotiz>>;

function verlangeNotizSchreiben(akteur: Akteur): void {
  verlangeSchreiben(akteur);
  verlangeUneingeschraenkt(akteur);
}

/** Der Artikel muss vorhanden sein; ein entfallener bleibt nur stehen, wenn er schon an der Notiz steht. */
function pruefeArtikel(artikelId: string | null, bisher: string | null): void {
  if (artikelId && artikelId !== bisher && !findeArtikel(artikelId)) throw new EingabeFehler({ artikelId: ARTIKEL_UNBEKANNT });
}

export async function legeWissenNotizAn(akteur: Akteur, eingabe: unknown) {
  verlangeNotizSchreiben(akteur);
  const daten = pruefe(notizSchema, eingabe);
  pruefeArtikel(daten.artikelId, null);
  return db.$transaction(async (tx) => {
    const notiz = await tx.wissenNotiz.create({ data: { ...daten, erstelltVonId: akteur.nutzer.id }, include: MIT_VERFASSER });
    await auditEintrag(tx, akteur, "anlegen", "WissenNotiz", notiz.id, { artikelId: daten.artikelId });
    return notiz;
  });
}

/** Ersetzt alle Felder. */
export async function aendereWissenNotiz(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeNotizSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(notizSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.wissenNotiz.findUnique({ where: { id } });
    if (!alt) throw new NichtGefundenFehler(NOTIZ_UNBEKANNT);
    pruefeArtikel(daten.artikelId, alt.artikelId);
    const { count } = await tx.wissenNotiz.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.wissenNotiz.findUnique({ where: { id } }), NOTIZ_UNBEKANNT);
    const felder = (Object.keys(daten) as (keyof typeof daten)[]).filter((f) => String(daten[f] ?? "") !== String(alt[f] ?? ""));
    await auditEintrag(tx, akteur, "aendern", "WissenNotiz", id, { artikelId: daten.artikelId, felder });
    return tx.wissenNotiz.findUniqueOrThrow({ where: { id }, include: MIT_VERFASSER });
  });
}

export async function loescheWissenNotiz(akteur: Akteur, id: string): Promise<void> {
  verlangeUnterangabeLoeschen(akteur);
  verlangeUneingeschraenkt(akteur);
  await db.$transaction(async (tx) => {
    const { count } = await tx.wissenNotiz.deleteMany({ where: { id } });
    if (count === 0) throw new NichtGefundenFehler(NOTIZ_UNBEKANNT);
    await auditEintrag(tx, akteur, "loeschen", "WissenNotiz", id);
  });
}
