// Kontakte: Ansprechpartner mit Rolle (WEG-Verwaltung, Hausmeister, Handwerker … bzw. Bürge, Betreuer …).
//
// Ort (Paket „kontakte“): genau ein Mietverhältnis ODER beliebig viele Wohnobjekte ODER „allgemein“ (für alle
// Objekte wählbar, Paket „nacharbeit7“: auch zusätzlich zu einzelnen Zuordnungen, Kennzeichen `fuerAlleObjekte`). Beim Anlegen
// festgelegt; an welchen Objekten ein Kontakt hängt, ändert danach kontakt-objekte.ts, ein Kontakt am Mietverhältnis bleibt
// dort. Gespeichert und gelesen werden nur die Zuordnungen (KontaktObjekt); die alte Spalte `wohnobjektId` wird mitgeführt
// (src/server/kontakte/zuordnung.ts). `fuerMieter` gilt je Zuordnung.
//
// Rechte:
//   Kontakt            sehen                            ändern                                   löschen (nur Web-Sitzung)
//   am Mietverhältnis  wie die Einheit                  ab EDITOR mit Recht an der Einheit       wie ändern
//   an Objekten        mindestens ein Objekt lesbar;    ab EDITOR mit Recht an mindestens einem  ab EDITOR mit Recht an ALLEN
//                      genannt werden nur lesbare       Objekt, wenn alle Objekte lesbar sind    Objekten
//   allgemein (auch    alle Personen der Verwaltung;    nur ADMIN über die Web-Sitzung           nur ADMIN
//   mit Zuordnungen)   genannt nur lesbare Objekte
// Mieter haben hier nichts zu suchen; ihr Weg ist mieterportal.ts (nur Zuordnungen mit `fuerMieter`).

import { KONTAKT_ROLLE_BEZEICHNUNG, rolleErlaubt, sortiereKontakte, type KontaktOrt, type KontaktRolle } from "@/lib/kontakt-rolle";
import { ortGibtEsNicht } from "@/lib/dokument-ort";
import { kontaktFreigabeErlaubt, MELDUNG_FREIGABE_KONTAKT } from "@/lib/mieter-freigabe";
import type { Prisma } from "@/generated/prisma/client";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import { darfSchreiben, darfUnterangabeLoeschen, darfVerwalten, type Akteur } from "@/server/access/regeln";
import { ALLGEMEINER_KONTAKT, kontaktBedingung, kontaktObjektBedingung, ladeSicht, NUR_ADMIN_KONTAKT, undBereich, verlangeHuellenOrt, type Sicht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { markiereEmailHerkunft } from "@/server/gmail/adress-herkunft";
import { neueZuordnungen, sperreKontakt, ZUERST } from "@/server/kontakte/zuordnung";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { kontaktSchema } from "./kontakt-schemata";
import { ortExistiert } from "./finanz-ort";

export const UNBEKANNT_KONTAKT = "Diesen Kontakt gibt es nicht.";
export const MELDUNG_ORT = "Bitte den Ort angeben: ein Mietverhältnis, ein oder mehrere Wohnobjekte oder „allgemein“ – nicht beides zugleich.";
export const MELDUNG_ALLGEMEIN = "Allgemeine Kontakte (für alle Objekte) legen nur Administratoren an und ändern sie, und nur über die Web-Oberfläche.";
export const MELDUNG_NUR_LESBAR = "Dieser Kontakt gilt nicht nur für Objekte, die Sie bearbeiten. Ändern kann ihn ein Administrator.";
export const MELDUNG_LOESCHEN_ALLE = "Dieser Kontakt gilt auch für Objekte, die Sie nicht bearbeiten. Löschen kann ihn ein Administrator.";
export const MELDUNG_FREIGABE_MENSCH = "Einen Kontakt gibt nur ein Mensch in der Web-Oberfläche für Mieter frei, kein API-Key oder Assistent.";
export const MELDUNG_FREIGABE_OBJEKT = "Die Freigabe für Mieter gilt je Objekt. Bitte sie auf der Kontaktkarte am Objekt setzen.";
const MAX_OBJEKTE = 100;

/** Ort beim Auflisten; `allgemein` hat keine Id. */
export type KontaktOrtAngabe = { art: KontaktOrt; id: string } | { art: "allgemein" };
/** Ort beim Anlegen; keine Objekte = allgemein. */
export type KontaktZiel = { art: "mietverhaeltnis"; id: string } | { art: "objekte"; ids: string[] };

const ORT_NAME: Record<KontaktOrt, string> = { wohnobjekt: "am Wohnobjekt", mietverhaeltnis: "am Mietverhältnis" };

const gueltigeId = (w: unknown): w is string => typeof w === "string" && /^[A-Za-z0-9_-]{1,50}$/.test(w);

/**
 * Ziel aus der Eingabe: `mietverhaeltnisId`, `wohnobjektId`, `wohnobjektIds` oder das Feld `ort` der Formulare („allgemein“,
 * „wohnobjekt:<id>“). Fehlt jede Angabe, ist das ein Fehler – allgemein wird ein Kontakt nur ausdrücklich.
 */
export function leseKontaktZiel(eingabe: unknown): KontaktZiel {
  const e = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const fehler = () => new EingabeFehler({ ort: MELDUNG_ORT }, MELDUNG_ORT);
  const gesetzt = (w: unknown) => w !== undefined && w !== null && w !== "";
  const angaben = [e.mietverhaeltnisId, e.wohnobjektId, e.wohnobjektIds, e.ort].filter(gesetzt);
  if (angaben.length !== 1) throw fehler();
  const [w] = angaben;
  if (w === e.ort) {
    if (w === "allgemein") return { art: "objekte", ids: [] };
    const id = typeof w === "string" && w.startsWith("wohnobjekt:") ? w.slice("wohnobjekt:".length) : null;
    if (!gueltigeId(id)) throw fehler();
    return { art: "objekte", ids: [id] };
  }
  if (w === e.wohnobjektIds) {
    if (!Array.isArray(w) || w.length === 0 || w.length > MAX_OBJEKTE || !w.every(gueltigeId)) throw fehler();
    return { art: "objekte", ids: [...new Set(w)] };
  }
  const id = typeof w === "string" ? w.trim() : w;
  if (!gueltigeId(id)) throw fehler();
  return gesetzt(e.mietverhaeltnisId) ? { art: "mietverhaeltnis", id } : { art: "objekte", ids: [id] };
}

const rollenOrt = (mietverhaeltnisId: string | null): KontaktOrt => (mietverhaeltnisId ? "mietverhaeltnis" : "wohnobjekt");

function pruefeRolle(rolle: KontaktRolle, ort: KontaktOrt) {
  if (!rolleErlaubt(rolle, ort)) {
    throw new EingabeFehler({ rolle: `Die Rolle „${KONTAKT_ROLLE_BEZEICHNUNG[rolle]}“ ist ${ORT_NAME[ort]} nicht vorgesehen.` });
  }
}

/** Freigabe für Mieter: nur ein Mensch, nur an einem Objekt. */
function pruefeFreigabe(akteur: Akteur, fuerMieter: boolean | undefined, amObjekt: boolean) {
  if (fuerMieter !== undefined && akteur.art === "key") throw new VerbotenFehler(MELDUNG_FREIGABE_MENSCH);
  if (fuerMieter && !kontaktFreigabeErlaubt(amObjekt ? "wohnobjekt" : "mietverhaeltnis")) throw new EingabeFehler({ fuerMieter: MELDUNG_FREIGABE_KONTAKT });
}

const mitObjekten = (s: Sicht) =>
  ({
    objekte: {
      where: kontaktObjektBedingung(s),
      select: { wohnobjektId: true, fuerMieter: true, wohnobjekt: { select: { id: true, name: true, status: true } } },
      orderBy: [...ZUERST],
    },
  }) satisfies Prisma.KontaktInclude;
type MitObjekten = Prisma.KontaktGetPayload<{ include: ReturnType<typeof mitObjekten> }>;

/** Ausgabe: Objekte nur, soweit sichtbar; `wohnobjektId` nur, wenn es genau eines ist. Die abgelösten Spalten bleiben innen. */
function ausgabe({ altWohnobjektId, altFuerMieter, fuerAlleObjekte, objekte, ...k }: MitObjekten) {
  void [altWohnobjektId, altFuerMieter]; // nur mitgeführt, es gelten die Zuordnungen
  return {
    ...k,
    /** für alle Objekte wählbar, auch wenn er zusätzlich an `objekte` steht */
    allgemein: fuerAlleObjekte,
    wohnobjektId: objekte.length === 1 ? objekte[0]!.wohnobjektId : null,
    objekte: objekte.map((o) => ({ ...o.wohnobjekt, fuerMieter: o.fuerMieter })),
  };
}
export type KontaktAnsicht = ReturnType<typeof ausgabe>;

const treffer = async (tx: Tx | typeof db, id: string, bedingung: Prisma.KontaktWhereInput | undefined) =>
  (await tx.kontakt.count({ where: undBereich<Prisma.KontaktWhereInput>({ id }, bedingung) })) > 0;

/** Rechte an einem Kontakt laut Dateikopf: unsichtbar → 404, sichtbar ohne Recht → 403. */
export async function verlangeKontakt(akteur: Akteur, id: string, recht: "lesen" | "aendern", tx: Tx | typeof db = db): Promise<void> {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  if (!(await treffer(tx, id, kontaktBedingung(s)))) throw new NichtGefundenFehler(UNBEKANNT_KONTAKT);
  if (recht === "lesen") return;
  verlangeSchreiben(akteur);
  if (!darfVerwalten(akteur) && (await treffer(tx, id, NUR_ADMIN_KONTAKT))) throw new VerbotenFehler(MELDUNG_ALLGEMEIN);
  if (s.bereich && !(await treffer(tx, id, kontaktBedingung(s, "aendern")))) throw new VerbotenFehler(MELDUNG_NUR_LESBAR);
}

async function verlangeLoeschen(akteur: Akteur, id: string, wohnobjektIds: string[], tx: Tx | typeof db) {
  await verlangeKontakt(akteur, id, "aendern", tx);
  const s = await ladeSicht(akteur);
  if (s.bereich && wohnobjektIds.some((w) => !s.bereich!.objekte.aendern.has(w))) throw new VerbotenFehler(MELDUNG_LOESCHEN_ALLE);
}

/** Recht, diesen Kontakt zu löschen (auch beim Zusammenführen): Recht zum Ändern an allen seinen Objekten, allgemeine nur ADMIN. */
export async function verlangeKontaktLoeschen(akteur: Akteur, id: string, tx: Tx | typeof db = db): Promise<void> {
  verlangeUnterangabeLoeschen(akteur);
  const objekte = await tx.kontaktObjekt.findMany({ where: { kontaktId: id }, select: { wohnobjektId: true } });
  await verlangeLoeschen(akteur, id, objekte.map((o) => o.wohnobjektId), tx);
}

/** Was die Person mit diesem Kontakt darf, für die Knöpfe der Kontaktkarte; `grund` erklärt, warum sie ihn nicht ändert. */
export async function kontaktRechte(akteur: Akteur, id: string): Promise<{ aendern: boolean; loeschen: boolean; grund: string | null }> {
  await verlangeKontakt(akteur, id, "lesen");
  const versuch = (p: Promise<void>) => p.then(() => null, (e: unknown) => (e instanceof VerbotenFehler ? e.message : Promise.reject(e)));
  const grund = await versuch(verlangeKontakt(akteur, id, "aendern"));
  if (grund) return { aendern: false, loeschen: false, grund };
  const objekte = await db.kontaktObjekt.findMany({ where: { kontaktId: id }, select: { wohnobjektId: true } });
  const sperre = await versuch(verlangeLoeschen(akteur, id, objekte.map((o) => o.wohnobjektId), db));
  return { aendern: true, loeschen: darfUnterangabeLoeschen(akteur) && !sperre, grund: null };
}

/**
 * Kontakte eines Orts, nach Rolle (feste Reihenfolge) und Name sortiert. Am Wohnobjekt mit `fuerMieter` dieser Zuordnung,
 * sonst `false`. `aenderbar` und `loeschbar` wie `kontaktRechte`, für alle Zeilen in einer Abfrage.
 */
export async function listeKontakte(akteur: Akteur, ort: KontaktOrtAngabe) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  let where: Prisma.KontaktWhereInput = ALLGEMEINER_KONTAKT;
  if (ort.art !== "allgemein") {
    if (!(await ortExistiert(db, ort.art, ort.id))) throw new NichtGefundenFehler(ortGibtEsNicht(ort.art));
    await verlangeHuellenOrt(akteur, ort.art === "wohnobjekt" ? { wohnobjektId: ort.id } : { mietverhaeltnisId: ort.id }, "lesen", ortGibtEsNicht(ort.art));
    where = ort.art === "wohnobjekt" ? { objekte: { some: { wohnobjektId: ort.id } } } : { mietverhaeltnisId: ort.id };
  }
  const liste = await db.kontakt.findMany({ where, include: mitObjekten(s) });
  const erlaubt = s.bereich
    ? new Set((await db.kontakt.findMany({ where: undBereich<Prisma.KontaktWhereInput>({ id: { in: liste.map((k) => k.id) } }, kontaktBedingung(s, "aendern")), select: { id: true } })).map((k) => k.id))
    : null;
  return sortiereKontakte(
    liste.map((k) => {
      const a = ausgabe(k);
      const aenderbar = darfSchreiben(akteur) && (!a.allgemein || darfVerwalten(akteur)) && (!erlaubt || erlaubt.has(k.id));
      return {
        ...a,
        fuerMieter: ort.art === "wohnobjekt" && a.objekte.some((o) => o.id === ort.id && o.fuerMieter),
        aenderbar,
        // Änderbar heißt: Alle Objekte sind sichtbar; löschen verlangt an jedem das Recht zum Ändern.
        loeschbar: aenderbar && darfUnterangabeLoeschen(akteur) && a.objekte.every((o) => !s.bereich || s.bereich.objekte.aendern.has(o.id)),
      };
    }),
  );
}

export async function holeKontakt(akteur: Akteur, id: string): Promise<KontaktAnsicht> {
  await verlangeKontakt(akteur, id, "lesen");
  const k = await db.kontakt.findUnique({ where: { id }, include: mitObjekten(await ladeSicht(akteur)) });
  if (!k) throw new NichtGefundenFehler(UNBEKANNT_KONTAKT);
  return ausgabe(k);
}

/** `eingabe` enthält die Felder und genau eine Ortsangabe (`leseKontaktZiel`). */
export async function legeKontaktAn(akteur: Akteur, eingabe: unknown): Promise<KontaktAnsicht> {
  verlangeSchreiben(akteur);
  const ziel = leseKontaktZiel(eingabe);
  const { fuerMieter, ...daten } = pruefe(kontaktSchema, eingabe);
  const objektIds = ziel.art === "objekte" ? ziel.ids : [];
  pruefeRolle(daten.rolle, ziel.art === "objekte" ? "wohnobjekt" : "mietverhaeltnis");
  pruefeFreigabe(akteur, fuerMieter, objektIds.length > 0);
  if (ziel.art === "mietverhaeltnis") await verlangeHuellenOrt(akteur, { mietverhaeltnisId: ziel.id }, "aendern", ortGibtEsNicht("mietverhaeltnis"));
  else if (objektIds.length === 0 && !darfVerwalten(akteur)) throw new VerbotenFehler(MELDUNG_ALLGEMEIN);
  for (const wohnobjektId of objektIds) await verlangeHuellenOrt(akteur, { wohnobjektId }, "aendern", ortGibtEsNicht("wohnobjekt"));
  const s = await ladeSicht(akteur);
  return db.$transaction(async (tx) => {
    for (const [art, id] of ziel.art === "mietverhaeltnis" ? [["mietverhaeltnis", ziel.id] as const] : objektIds.map((o) => ["wohnobjekt", o] as const)) {
      if (!(await ortExistiert(tx, art, id))) throw new NichtGefundenFehler(ortGibtEsNicht(art));
    }
    const k = await tx.kontakt.create({
      data: {
        ...daten,
        ...(ziel.art === "mietverhaeltnis" ? { mietverhaeltnisId: ziel.id } : neueZuordnungen(objektIds, fuerMieter)),
        ...markiereEmailHerkunft(akteur, undefined, daten.email),
      },
      include: mitObjekten(s),
    });
    await auditEintrag(tx, akteur, "anlegen", "Kontakt", k.id, { ...ortDetails(k.mietverhaeltnisId, objektIds), rolle: k.rolle, name: k.name || k.firma });
    return ausgabe(k);
  });
}

/** Ort eines Kontakts fürs AuditLog: ein Objekt wie bisher als `wohnobjektId`, mehrere als Liste. */
function ortDetails(mietverhaeltnisId: string | null, objektIds: readonly string[]) {
  if (mietverhaeltnisId) return { mietverhaeltnisId };
  if (objektIds.length === 0) return { allgemein: true };
  return objektIds.length === 1 ? { wohnobjektId: objektIds[0]! } : { wohnobjektIds: [...objektIds] };
}

/**
 * Ändert alle Felder außer dem Ort. `fuerMieter` gilt für die Zuordnung zum Objekt `wohnobjektId` der Eingabe (Formular am
 * Objekt), ohne diese Angabe für die einzige; fehlt es, bleibt die Freigabe, wie sie ist.
 */
export async function aendereKontakt(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<KontaktAnsicht> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { fuerMieter, ...daten } = pruefe(kontaktSchema, eingabe);
  const amObjekt = (eingabe as { wohnobjektId?: unknown }).wohnobjektId;
  const s = await ladeSicht(akteur);
  return db.$transaction(async (tx) => {
    const alt = await sperreKontakt(tx, id);
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT_KONTAKT);
    await verlangeKontakt(akteur, id, "aendern", tx);
    pruefeRolle(daten.rolle, rollenOrt(alt.mietverhaeltnisId));
    pruefeFreigabe(akteur, fuerMieter, alt.objekte.length > 0);
    const { count } = await tx.kontakt.updateMany({
      where: { id, version },
      data: { ...daten, ...markiereEmailHerkunft(akteur, alt.email, daten.email), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.kontakt.findUnique({ where: { id } }), UNBEKANNT_KONTAKT);
    if (fuerMieter !== undefined && alt.objekte.length > 0) await setzeFreigabeInTx(tx, akteur, id, alt.objekte, amObjekt, fuerMieter);
    await auditEintrag(tx, akteur, "aendern", "Kontakt", id, { felder: [...Object.keys(daten), ...(fuerMieter === undefined ? [] : ["fuerMieter"])], rolle: daten.rolle });
    return ausgabe(await tx.kontakt.findUniqueOrThrow({ where: { id }, include: mitObjekten(s) }));
  });
}

async function setzeFreigabeInTx(tx: Tx, akteur: Akteur, id: string, objekte: { wohnobjektId: string; fuerMieter: boolean }[], amObjekt: unknown, fuerMieter: boolean) {
  const zuordnung = objekte.find((o) => o.wohnobjektId === amObjekt) ?? (objekte.length === 1 ? objekte[0]! : null);
  if (!zuordnung) throw new EingabeFehler({ fuerMieter: MELDUNG_FREIGABE_OBJEKT });
  if (zuordnung.fuerMieter === fuerMieter) return;
  await verlangeHuellenOrt(akteur, { wohnobjektId: zuordnung.wohnobjektId }, "aendern", UNBEKANNT_KONTAKT);
  await tx.kontaktObjekt.update({ where: { kontaktId_wohnobjektId: { kontaktId: id, wohnobjektId: zuordnung.wohnobjektId } }, data: { fuerMieter } });
  const erste = objekte[0]!.wohnobjektId === zuordnung.wohnobjektId;
  if (erste) await tx.kontakt.update({ where: { id }, data: { altFuerMieter: fuerMieter } });
}

/** Löschen nur über die Web-Sitzung, nie über Keys; Rechte im Dateikopf. Aufgaben, Schäden und E-Mails verlieren nur den Verweis. */
export async function loescheKontakt(akteur: Akteur, id: string): Promise<KontaktOrtAngabe> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const k = await sperreKontakt(tx, id);
    if (!k) throw new NichtGefundenFehler(UNBEKANNT_KONTAKT);
    const objektIds = k.objekte.map((o) => o.wohnobjektId);
    await verlangeLoeschen(akteur, id, objektIds, tx);
    await tx.kontakt.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Kontakt", id, { ...ortDetails(k.mietverhaeltnisId, objektIds), rolle: k.rolle, name: k.name || k.firma });
    if (k.mietverhaeltnisId) return { art: "mietverhaeltnis", id: k.mietverhaeltnisId };
    return objektIds[0] ? { art: "wohnobjekt", id: objektIds[0] } : { art: "allgemein" };
  });
}
