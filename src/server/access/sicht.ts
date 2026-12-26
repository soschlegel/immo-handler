// Eingeschränkte Sicht an einer Stelle (Paket „zugang“, Entwurf Abschnitt 4): Bereich eines Akteurs (je Anfrage
// einmal aus der Datenbank geladen und am Akteur-Objekt zwischengespeichert), Prisma-Bedingungen je Art von
// Ort-Bezug und Prüfungen. Dienste nutzen nur diese Bausteine, nie eigene Bereichslogik.
//
// Für uneingeschränkte Akteure sind alle Bausteine neutral: kein Filter (`undefined`), keine Abfrage.
// Alles außerhalb des Bereichs verhält sich wie nicht vorhanden (404); nur Lesbares ohne das verlangte Recht gibt 403.

import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { db } from "@/server/db";
import { orteDesEigentuemers } from "@/server/eigentum/wirksam";
import { baueBereich, ortErlaubt, wohnobjektErlaubt, type AufgeloesterOrt, type Bereich, type OrtRecht } from "./bereich";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "./fehler";
import { verlangeUnterangabeLoeschen, verlangeVerwalten } from "./pruefen";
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

// Prisma-Bedingungen je Art von Ort-Bezug stehen in sicht-bedingungen.ts (Paket „pflege3“: geteilt); Dienste holen
// sie nur über diese Datei (Wächter-Test sicht-bedingungen.test.ts).
export * from "./sicht-bedingungen";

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

/**
 * Wer ein Dokument löschen darf: wie `verlangeZusatzrecht`. Geschützte Dokumente (Selbstauskunft und Nachweise eines Mieters)
 * dürfen zusätzlich Bearbeiter löschen, die am Ort ändern dürfen – sie müssen Löschfristen einhalten können (Paket „ansicht“).
 * Nur in der Web-Oberfläche. `imBereich` prüft das Recht am Dokument (nur für eingeschränkte Akteure eine Abfrage).
 */
export async function verlangeDokumentLoeschen(akteur: Akteur, geschuetzt: boolean, imBereich: (recht: OrtRecht) => Promise<void>): Promise<void> {
  if (geschuetzt) {
    verlangeUnterangabeLoeschen(akteur);
    return imBereich("aendern");
  }
  if (istEingeschraenkt(akteur)) return imBereich("zusatz");
  verlangeVerwalten(akteur);
}

/**
 * Darf die Person für diesen Eigentümer handeln, z. B. seine Versandwege pflegen (Paket „mailversand“)? Administratoren immer, sonst
 * Bearbeiter, deren Zugang mit ihm verknüpft ist – auch, wenn sie uneingeschränkt alles sehen; nie über einen API-Key.
 */
export async function darfFuerEigentuemer(akteur: Akteur, eigentuemerId: string): Promise<boolean> {
  if (darfVerwalten(akteur)) return true;
  if (akteur.art !== "sitzung" || !darfSchreiben(akteur)) return false;
  const s = await ladeSicht(akteur);
  if (s.bereich) return s.bereich.eigentuemerIds.includes(eigentuemerId);
  return (await db.einladungEigentuemer.count({ where: { eigentuemerId, einladung: { email: normalisiereEmail(akteur.nutzer.email) } } })) > 0;
}

export async function verlangeFuerEigentuemer(akteur: Akteur, eigentuemerId: string, meldung404: string): Promise<void> {
  if (await darfFuerEigentuemer(akteur, eigentuemerId)) return;
  const s = await ladeSicht(akteur);
  if (s.bereich && !s.sichtbareEigentuemer.has(eigentuemerId)) throw new NichtGefundenFehler(meldung404);
  throw new VerbotenFehler("Das dürfen nur Administratoren und Personen, deren Zugang mit diesem Eigentümer verknüpft ist, und nur in der Web-Oberfläche.");
}

/** Dasselbe für den Knopf der Oberfläche, aus den Rechten am Ort des Dokuments. */
export function darfDokumentLoeschen(rechte: OrtRechte, geschuetzt: boolean): boolean {
  return rechte.verwalten || (geschuetzt && rechte.unterangabeLoeschen);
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
