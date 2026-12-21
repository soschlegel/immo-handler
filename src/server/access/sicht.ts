// Eingeschränkte Sicht an einer Stelle (Paket „zugang“, Entwurf Abschnitt 4): Bereich eines Akteurs (je Anfrage
// einmal aus der Datenbank geladen und am Akteur-Objekt zwischengespeichert), Prisma-Bedingungen je Art von
// Ort-Bezug und Prüfungen. Dienste nutzen nur diese Bausteine, nie eigene Bereichslogik.
//
// Für uneingeschränkte Akteure sind alle Bausteine neutral: kein Filter (`undefined`), keine Abfrage.
// Alles außerhalb des Bereichs verhält sich wie nicht vorhanden (404); nur Lesbares ohne das verlangte Recht gibt 403.

import type { Prisma } from "@/generated/prisma/client";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { db } from "@/server/db";
import { orteDesEigentuemers } from "@/server/eigentum/wirksam";
import { baueBereich, ortErlaubt, wohnobjektErlaubt, type AufgeloesterOrt, type Bereich, type OrtRecht } from "./bereich";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "./fehler";
import { verlangeVerwalten } from "./pruefen";
import { darfSchreiben, darfUnterangabeLoeschen, darfVerwalten, type Akteur } from "./regeln";

export type { Bereich, OrtRecht } from "./bereich";

export interface Sicht {
  /** null = uneingeschränkt (alles wie bisher) */
  bereich: Bereich | null;
  /** Nutzer-Id (eigene E-Mails, Eingang) */
  nutzerId: string;
  /** Hausverwaltungen, die die Person selbst angelegt hat und die noch an keinem Wohnobjekt hängen */
  eigeneHausverwaltungen: Set<string>;
  /** Eigentümer mit Anteil an einem lesbaren Ort (von fremden nur Name und Anteil) */
  sichtbareEigentuemer: Set<string>;
}

const zwischenspeicher = new WeakMap<Akteur, Promise<Sicht>>();

export function istEingeschraenkt(akteur: Akteur): boolean {
  return akteur.nutzer.eingeschraenkt === true && akteur.nutzer.rolle !== "ADMIN";
}

/** Bereich des Akteurs; je Akteur-Objekt (= je Anfrage) einmal geladen. */
export function ladeSicht(akteur: Akteur): Promise<Sicht> {
  if (!istEingeschraenkt(akteur)) {
    return Promise.resolve({ bereich: null, nutzerId: akteur.nutzer.id, eigeneHausverwaltungen: new Set(), sichtbareEigentuemer: new Set() });
  }
  let sicht = zwischenspeicher.get(akteur);
  if (!sicht) {
    sicht = ladeBereichAusDatenbank(akteur);
    zwischenspeicher.set(akteur, sicht);
    sicht.catch(() => zwischenspeicher.delete(akteur));
  }
  return sicht;
}

/** Nach einer Änderung am eigenen Bereich in derselben Anfrage (z. B. neues Wohnobjekt) neu laden. */
export function vergesseSicht(akteur: Akteur): void {
  zwischenspeicher.delete(akteur);
}

async function ladeBereichAusDatenbank(akteur: Akteur): Promise<Sicht> {
  return ladeBereichFuer(akteur.nutzer.email, akteur.nutzer.id, darfSchreiben(akteur), akteur.art === "sitzung");
}

/**
 * Bereich einer Person (über ihre Einladung) aus der Datenbank. Für Akteure über `ladeSicht`; für die Ansicht der
 * Administratoren („wer sieht was“) mit der Rolle der Einladung und Web-Sitzung.
 */
export async function ladeBereichFuer(email: string, nutzerId: string, schreiben: boolean, sitzung: boolean): Promise<Sicht> {
  const einladung = await db.einladung.findUnique({
    where: { email: normalisiereEmail(email) },
    select: { eigentuemer: { select: { eigentuemerId: true } }, freigaben: { select: { wohnobjektId: true, recht: true } } },
  });
  const eigentuemerIds = einladung?.eigentuemer.map((e) => e.eigentuemerId) ?? [];
  const freigaben = einladung?.freigaben ?? [];
  const orte = await Promise.all(eigentuemerIds.map((id) => orteDesEigentuemers(db, id)));
  const [einheitenDerFreigaben, angelegteHv] = await Promise.all([
    freigaben.length > 0
      ? db.wohnung.findMany({ where: { wohnobjektId: { in: freigaben.map((f) => f.wohnobjektId) } }, select: { id: true, wohnobjektId: true } })
      : Promise.resolve([]),
    db.auditLog.findMany({
      where: { nutzerId, aktion: "anlegen", objektArt: "Hausverwaltung" },
      select: { objektId: true },
    }),
  ]);
  const bereich = baueBereich({
    darfSchreiben: schreiben,
    sitzung,
    eigentuemerIds,
    eigen: {
      wohnobjektIds: orte.flatMap((o) => [...o.wohnobjektIds]),
      objektEintraegeIds: orte.flatMap((o) => [...o.objektEintraegeIds]),
      // Nur lesen, wenn keiner der Eigentümer der Person die Einträge als „eigen“ hat.
      objektEintraegeNurLesen: orte
        .flatMap((o) => [...o.objektEintraegeNurLesen])
        .filter((id) => orte.every((o) => !o.objektEintraegeIds.has(id) || o.objektEintraegeNurLesen.has(id))),
      wohnungIds: orte.flatMap((o) => [...o.wohnungIds]),
    },
    freigaben,
    einheitenDerFreigaben,
  });
  const [eigeneHv, anteile] = await Promise.all([
    angelegteHv.length > 0
      ? db.hausverwaltung.findMany({ where: { id: { in: angelegteHv.map((a) => a.objektId) }, wohnobjekte: { none: {} } }, select: { id: true } })
      : Promise.resolve([]),
    db.eigentumsanteil.findMany({
      where: { OR: [{ wohnobjektId: { in: [...bereich.objekte.lesen] } }, { wohnungId: { in: [...bereich.wohnungen.lesen] } }] },
      select: { eigentuemerId: true },
    }),
  ]);
  return {
    bereich,
    nutzerId,
    eigeneHausverwaltungen: new Set(eigeneHv.map((h) => h.id)),
    sichtbareEigentuemer: new Set([...eigentuemerIds, ...anteile.map((a) => a.eigentuemerId)]),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Prisma-Bedingungen je Art von Ort-Bezug. `undefined` = kein Filter (uneingeschränkt).
// ---------------------------------------------------------------------------------------------------------------

const ids = (s: Set<string>) => ({ in: [...s] });

/** Verknüpft eine Bedingung mit dem Bereich: `{ AND: [basis, bereich] }`, ohne Bereich unverändert. */
export function undBereich<W extends object>(basis: W, bereich: object | undefined): W {
  return bereich === undefined ? basis : ({ AND: [basis, bereich] } as unknown as W);
}

/** Wohnobjekte: lesen = Hüllen, ändern/Zusatz = Objekte mit diesem Recht. */
export function wohnobjektBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.WohnobjektWhereInput | undefined {
  if (!s.bereich) return undefined;
  return { id: ids(recht === "lesen" ? s.bereich.huellen : s.bereich.objekte[recht]) };
}

/** Wohnobjekte, deren Einträge am Objekt im Bereich liegen (Auswahl „am Objekt“ für Buchungen, Dokumente …). */
export function objektEintraegeBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.WohnobjektWhereInput | undefined {
  return s.bereich ? { id: ids(s.bereich.objekte[recht]) } : undefined;
}

/** Szenarien des Kaufrechners (Paket „kaufrechner“): gehören zum Objekt wie die Einträge am Objekt. */
export function szenarioBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.SzenarioWhereInput | undefined {
  return s.bereich ? { wohnobjektId: ids(s.bereich.objekte[recht]) } : undefined;
}

/**
 * Einträge mit Pflichtfeld `wohnobjektId`, die zum Objekt gehören wie die Einträge am Objekt (Paket „kauf3“: Zustand
 * der Bauteile, Besichtigungen, Unterlagenliste, Hinweise aus den Unterlagen).
 */
export function amObjektBedingung(s: Sicht, recht: OrtRecht = "lesen"): { wohnobjektId: { in: string[] } } | undefined {
  return s.bereich ? { wohnobjektId: ids(s.bereich.objekte[recht]) } : undefined;
}

/**
 * Vorschläge aus Exposé bzw. Mietspiegel (Paket „kauf2“): ohne Einheit wie Einträge am Objekt, mit Einheit
 * (Vergleichsmiete einer Einheit) wie die Einheit.
 */
export function auslesevorschlagBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.AuslesevorschlagWhereInput | undefined {
  if (!s.bereich) return undefined;
  return { OR: [{ wohnungId: null, wohnobjektId: ids(s.bereich.objekte[recht]) }, { wohnungId: ids(s.bereich.wohnungen[recht]) }] };
}

/** Einheiten. */
export function wohnungBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.WohnungWhereInput | undefined {
  return s.bereich ? { id: ids(s.bereich.wohnungen[recht]) } : undefined;
}

/** Einträge mit Pflichtfeld `wohnungId` (Mietverhältnis, Abrechnung, Grundsteuer, Selbstnutzung, Exposé). */
export function anWohnungBedingung(s: Sicht, recht: OrtRecht = "lesen"): { wohnungId: { in: string[] } } | undefined {
  return s.bereich ? { wohnungId: ids(s.bereich.wohnungen[recht]) } : undefined;
}

/** Einträge an einem Mietverhältnis (Mieter, Übergabeprotokoll, Mietvertragsentwurf, Mieter-Zugang). */
export function anMietverhaeltnisBedingung(s: Sicht, recht: OrtRecht = "lesen") {
  return s.bereich ? { mietverhaeltnis: { wohnungId: ids(s.bereich.wohnungen[recht]) } } : undefined;
}

/** Einträge mit genau einem Ort `wohnobjektId | wohnungId` (Buchung, Darlehen, Aufgabe, Vertrag, Zähler, Energieausweis). */
export function objektOderWohnungBedingung(s: Sicht, recht: OrtRecht = "lesen") {
  if (!s.bereich) return undefined;
  return { OR: [{ wohnobjektId: ids(s.bereich.objekte[recht]) }, { wohnungId: ids(s.bereich.wohnungen[recht]) }] };
}

/** Wohnobjekte für Angaben, die zur Hülle gehören (Kontakte, Energieausweis am Objekt): lesen = Hüllen. */
function huellenIds(b: Bereich, recht: OrtRecht) {
  return ids(recht === "lesen" ? b.huellen : b.objekte[recht]);
}

/** Kontakte: am Wohnobjekt (gehören zur Hülle) oder am Mietverhältnis. */
export function kontaktBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.KontaktWhereInput | undefined {
  if (!s.bereich) return undefined;
  return { OR: [{ wohnobjektId: huellenIds(s.bereich, recht) }, { mietverhaeltnis: { wohnungId: ids(s.bereich.wohnungen[recht]) } }] };
}

/** Energieausweise: am Wohnobjekt (gehört zur Hülle) oder an einem Haus. */
export function energieausweisBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.EnergieausweisWhereInput | undefined {
  if (!s.bereich) return undefined;
  return { OR: [{ wohnobjektId: huellenIds(s.bereich, recht) }, { wohnungId: ids(s.bereich.wohnungen[recht]) }] };
}

/** Ort wie bei Dokumenten und E-Mails: Wohnobjekt, Einheit, Mietverhältnis oder Abrechnung. */
function vierOrte(b: Bereich, recht: OrtRecht) {
  const w = ids(b.wohnungen[recht]);
  return [{ wohnobjektId: ids(b.objekte[recht]) }, { wohnungId: w }, { mietverhaeltnis: { wohnungId: w } }, { abrechnung: { wohnungId: w } }];
}

const OHNE_ORT = { wohnobjektId: null, wohnungId: null, mietverhaeltnisId: null, abrechnungId: null };

/** Nicht zugeordnete E-Mails der eigenen Gmail-Verbindung (mit dem Recht des Bereichs an eigener Post). */
function eigenePost(s: Sicht, recht: OrtRecht) {
  return s.bereich?.eigenePost[recht] ? [{ ...OHNE_ORT, abgerufenVonId: s.nutzerId }] : [];
}

/** E-Mails: an einem Ort des Bereichs, oder nicht zugeordnet aus der eigenen Gmail-Verbindung. */
export function emailBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.EmailWhereInput | undefined {
  if (!s.bereich) return undefined;
  return { OR: [...vierOrte(s.bereich, recht), ...eigenePost(s, recht)] };
}

/** Dokumente: an einem Ort des Bereichs, oder ohne Ort an einer eigenen, nicht zugeordneten E-Mail. */
export function dokumentBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.DokumentWhereInput | undefined {
  if (!s.bereich) return undefined;
  return { OR: [...vierOrte(s.bereich, recht), ...eigenePost(s, recht).map((post) => ({ ...OHNE_ORT, email: post }))] };
}

/**
 * Hausverwaltungen: lesen, wenn mit einem lesbaren Wohnobjekt verknüpft (oder selbst angelegt und noch ohne Objekt);
 * ändern, wenn alle ihre Wohnobjekte im Bereich mit Änderungsrecht liegen.
 */
export function hausverwaltungBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.HausverwaltungWhereInput | undefined {
  if (!s.bereich) return undefined;
  const eigene = { id: ids(s.eigeneHausverwaltungen) };
  if (recht === "lesen") return { OR: [{ wohnobjekte: { some: { id: ids(s.bereich.huellen) } } }, eigene] };
  const alle = { wohnobjekte: { every: { id: ids(s.bereich.objekte[recht]) } } };
  return { OR: [{ ...alle, wohnobjekte: { ...alle.wohnobjekte, some: {} } }, eigene] };
}

/** Eigentümer, die an lesbaren Orten beteiligt sind (oder für die die Person handelt). */
export function eigentuemerBedingung(s: Sicht): Prisma.EigentuemerWhereInput | undefined {
  return s.bereich ? { id: ids(s.sichtbareEigentuemer) } : undefined;
}

/** Eigentumsanteile an lesbaren Orten (Einträge am Objekt bzw. Einheiten). */
export function eigentumsanteilBedingung(s: Sicht): Prisma.EigentumsanteilWhereInput | undefined {
  if (!s.bereich) return undefined;
  return { OR: [{ wohnobjektId: ids(s.bereich.objekte.lesen) }, { wohnungId: ids(s.bereich.wohnungen.lesen) }] };
}

/** true, wenn die Person für diesen Eigentümer handelt (volle Angaben) – bei uneingeschränkten immer. */
export function handeltFuer(s: Sicht, eigentuemerId: string): boolean {
  return !s.bereich || s.bereich.eigentuemerIds.includes(eigentuemerId);
}

// ---------------------------------------------------------------------------------------------------------------
// Prüfungen. Außerhalb des Bereichs → 404 (mit der Meldung des Dienstes für „gibt es nicht“), lesbar ohne Recht → 403.
// ---------------------------------------------------------------------------------------------------------------

/** Ort eines Eintrags; genau eine Angabe zählt (wie in den Diensten), sonst „ohne Ort“. */
export interface OrtAngabe {
  wohnobjektId?: string | null;
  wohnungId?: string | null;
  mietverhaeltnisId?: string | null;
  abrechnungId?: string | null;
}

const MELDUNG_NUR_LESEN = "Dieses Objekt ist für Sie nur lesbar.";
const MELDUNG_ZUSATZ = "Das dürfen Sie nur an eigenen Objekten.";

function verweigere(lesbar: boolean, recht: OrtRecht, meldung404: string): never {
  if (!lesbar) throw new NichtGefundenFehler(meldung404);
  throw new VerbotenFehler(recht === "zusatz" || recht === "ki" ? MELDUNG_ZUSATZ : MELDUNG_NUR_LESEN);
}

/**
 * Prüfung über eine Bedingung des Bereichs: `zaehle(recht)` zählt das Objekt mit der Bedingung (nur bei
 * eingeschränkten Akteuren aufgerufen). Kein Treffer beim Lesen → 404, lesbar ohne Recht → 403.
 */
export async function verlangeTreffer(akteur: Akteur, recht: OrtRecht, zaehle: (s: Sicht, recht: OrtRecht) => Promise<number>, meldung404 = "Nicht gefunden."): Promise<void> {
  const s = await ladeSicht(akteur);
  if (!s.bereich) return;
  if ((await zaehle(s, recht)) > 0) return;
  verweigere(recht !== "lesen" && (await zaehle(s, "lesen")) > 0, recht, meldung404);
}

/** Löst Mietverhältnis und Abrechnung auf ihre Einheit auf (nur für eingeschränkte Akteure). */
export async function loeseOrtAuf(ort: OrtAngabe): Promise<AufgeloesterOrt> {
  if (ort.wohnungId) return { art: "wohnung", id: ort.wohnungId };
  if (ort.wohnobjektId) return { art: "wohnobjekt", id: ort.wohnobjektId };
  if (ort.mietverhaeltnisId) {
    const mv = await db.mietverhaeltnis.findUnique({ where: { id: ort.mietverhaeltnisId }, select: { wohnungId: true } });
    return mv ? { art: "wohnung", id: mv.wohnungId } : { art: "keiner" };
  }
  if (ort.abrechnungId) {
    const a = await db.abrechnung.findUnique({ where: { id: ort.abrechnungId }, select: { wohnungId: true } });
    return a ? { art: "wohnung", id: a.wohnungId } : { art: "keiner" };
  }
  return { art: "keiner" };
}

/** true, wenn der Ort im Bereich mit diesem Recht liegt (uneingeschränkt: immer). */
export async function darfAmOrt(akteur: Akteur, ort: OrtAngabe, recht: OrtRecht): Promise<boolean> {
  const s = await ladeSicht(akteur);
  if (!s.bereich) return true;
  return ortErlaubt(s.bereich, await loeseOrtAuf(ort), recht);
}

/**
 * Verlangt den Ort im Bereich. `wohnobjektId` meint hier Einträge am Objekt (nicht die Hülle). Ohne Ort gilt für
 * eingeschränkte Akteure „nicht im Bereich“. Uneingeschränkt: keine Prüfung, keine Abfrage.
 */
export async function verlangeOrt(akteur: Akteur, ort: OrtAngabe, recht: OrtRecht, meldung404 = "Nicht gefunden."): Promise<void> {
  const s = await ladeSicht(akteur);
  if (!s.bereich) return;
  const aufgeloest = await loeseOrtAuf(ort);
  if (ortErlaubt(s.bereich, aufgeloest, recht)) return;
  verweigere(ortErlaubt(s.bereich, aufgeloest, "lesen"), recht, meldung404);
}

/**
 * Wie `verlangeOrt`, aber `wohnobjektId` meint die Hülle (Kontakte und Energieausweis am Objekt): lesen mit der
 * Hülle, ändern nur mit Recht an den Einträgen am Objekt.
 */
export async function verlangeHuellenOrt(akteur: Akteur, ort: OrtAngabe, recht: OrtRecht, meldung404 = "Nicht gefunden."): Promise<void> {
  if (ort.wohnobjektId) return verlangeWohnobjekt(akteur, ort.wohnobjektId, recht, meldung404);
  return verlangeOrt(akteur, ort, recht, meldung404);
}

/** Stammdaten eines Wohnobjekts: lesen als Hülle, ändern nur mit Recht an den Einträgen am Objekt. */
export async function verlangeWohnobjekt(akteur: Akteur, id: string, recht: OrtRecht, meldung404 = "Dieses Wohnobjekt gibt es nicht."): Promise<void> {
  const s = await ladeSicht(akteur);
  if (!s.bereich || wohnobjektErlaubt(s.bereich, id, recht)) return;
  verweigere(wohnobjektErlaubt(s.bereich, id, "lesen"), recht, meldung404);
}

/**
 * Was heute nur ADMIN darf (Löschen, Mieter-Zugänge): uneingeschränkt wie bisher nur ADMIN über die Web-Sitzung;
 * eingeschränkt nur an eigenen Orten mit Rolle EDITOR über die Web-Sitzung (Zusatzrecht).
 */
export async function verlangeZusatzrecht(akteur: Akteur, ort: OrtAngabe, meldung404 = "Nicht gefunden."): Promise<void> {
  if (!istEingeschraenkt(akteur)) return verlangeVerwalten(akteur);
  await verlangeOrt(akteur, ort, "zusatz", meldung404);
}

/** Für Dienste, die eingeschränkten Akteuren ganz verschlossen bleiben (nur uneingeschränkt nutzbar). */
export function verlangeUneingeschraenkt(akteur: Akteur): void {
  if (istEingeschraenkt(akteur)) throw new VerbotenFehler("Das ist mit eingeschränktem Zugriff nicht möglich.");
}

/** Wirft 404, wenn eine Liste von Ids nicht vollständig im Bereich liegt (z. B. Auswahl beim Export). */
export function imBereich(bereich: Set<string> | undefined, id: string): boolean {
  return bereich === undefined || bereich.has(id);
}

/**
 * Eigentümer eines neuen Wohnobjekts, das ein eingeschränkter Bearbeiter anlegt (bekommt 100 %): bei genau einem
 * verknüpften Eigentümer dieser, bei mehreren der gewählte (`eigentuemerId`), ohne Eigentümer abgelehnt.
 * Uneingeschränkt: null (Anteile setzt wie bisher nur ADMIN).
 */
export async function eigentuemerFuerNeuesObjekt(akteur: Akteur, gewaehlt: unknown): Promise<string | null> {
  const s = await ladeSicht(akteur);
  if (!s.bereich) return null;
  const eigene = s.bereich.eigentuemerIds;
  if (eigene.length === 0) {
    throw new RegelFehler("Neue Wohnobjekte legen nur Personen an, die für einen Eigentümer handeln. Bitte an einen Administrator wenden.");
  }
  if (eigene.length === 1 && (gewaehlt === undefined || gewaehlt === null || gewaehlt === "" || gewaehlt === eigene[0])) return eigene[0];
  if (typeof gewaehlt === "string" && eigene.includes(gewaehlt)) return gewaehlt;
  throw new EingabeFehler({ eigentuemerId: "Bitte den Eigentümer wählen, dem das neue Wohnobjekt gehört." });
}

/** Was eine Person an einem Ort darf – für Knöpfe der Oberfläche (die Dienste prüfen trotzdem selbst). */
export interface OrtRechte {
  /** anlegen und ändern */
  schreiben: boolean;
  /** Unterangaben löschen (Web-Sitzung ab Bearbeiter) */
  unterangabeLoeschen: boolean;
  /** was sonst nur ADMIN darf: löschen, Mieter-Zugänge (eingeschränkt: nur an eigenen Orten) */
  verwalten: boolean;
  /** KI-Auswertung anstoßen */
  ki: boolean;
}

/** Rechte an einem Ort (`wohnobjektId` = Einträge am Objekt und seine Stammdaten). Uneingeschränkt wie bisher. */
export async function rechteAmOrt(akteur: Akteur, ort: OrtAngabe): Promise<OrtRechte> {
  const s = await ladeSicht(akteur);
  if (!s.bereich) {
    return {
      schreiben: darfSchreiben(akteur),
      unterangabeLoeschen: darfUnterangabeLoeschen(akteur),
      verwalten: darfVerwalten(akteur),
      ki: darfSchreiben(akteur),
    };
  }
  const o = await loeseOrtAuf(ort);
  const aendern = ortErlaubt(s.bereich, o, "aendern");
  return {
    schreiben: aendern,
    unterangabeLoeschen: aendern && akteur.art === "sitzung",
    verwalten: ortErlaubt(s.bereich, o, "zusatz"),
    ki: ortErlaubt(s.bereich, o, "ki"),
  };
}

/**
 * Eigene Gmail-Verbindung (Zusatzrecht „Eigenes Gmail-Postfach“): uneingeschränkt wie bisher nur ADMIN; eingeschränkt
 * Bearbeiter über die Web-Sitzung. Der Start des OAuth-Ablaufs prüft nur das (synchron); Speichern, Zustand und
 * Pflege verlangen zusätzlich mindestens einen Eigentümer (`verlangeEigeneGmail`).
 */
export function verlangeGmailStart(akteur: Akteur): void {
  if (!istEingeschraenkt(akteur)) return verlangeVerwalten(akteur);
  if (akteur.art !== "sitzung" || !darfSchreiben(akteur)) {
    throw new VerbotenFehler("Ein eigenes Gmail-Postfach verbinden Bearbeiter nur über die Web-Oberfläche.");
  }
}

export async function verlangeEigeneGmail(akteur: Akteur): Promise<void> {
  verlangeGmailStart(akteur);
  const s = await ladeSicht(akteur);
  if (s.bereich && s.bereich.eigentuemerIds.length === 0) {
    throw new VerbotenFehler("Ein eigenes Gmail-Postfach gibt es für Personen, die für einen Eigentümer handeln.");
  }
}

/**
 * Sicht des Nutzers einer Gmail-Verbindung für den Abruf im Worker (Kanal SYSTEM): eingeschränkt, wenn seine
 * Einladung es sagt (nie ADMIN), sonst null (Abruf wie bisher). Rechte wie ein Bearbeiter in der Web-Sitzung.
 */
export async function sichtFuerNutzer(nutzerId: string): Promise<Sicht | null> {
  const u = await db.user.findUnique({ where: { id: nutzerId }, select: { email: true, rolle: true } });
  if (!u || u.rolle === "ADMIN") return null;
  const e = await db.einladung.findUnique({ where: { email: normalisiereEmail(u.email) }, select: { eingeschraenkt: true, rolle: true } });
  if (!e?.eingeschraenkt || e.rolle === "ADMIN") return null;
  return ladeBereichFuer(u.email, nutzerId, e.rolle === "EDITOR" && u.rolle === "EDITOR", true);
}
