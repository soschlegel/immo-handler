// Prisma-Bedingungen je Art von Ort-Bezug (Paket „pflege3“: aus sicht.ts gelöst). Einstieg bleibt sicht.ts: Dienste
// importieren diese Bausteine nur von dort (Wächter-Test sicht-bedingungen.test.ts). `undefined` = kein Filter.

import type { Prisma } from "@/generated/prisma/client";
import type { Bereich, OrtRecht } from "./bereich";
import type { Sicht } from "./sicht";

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

/**
 * Allgemeine Kontakte (Pakete „kontakte“, „nacharbeit7“): das Kennzeichen „für alle Objekte wählbar“ – nur dieses, nie „keine
 * Zuordnung“. Ein allgemeiner Kontakt darf zusätzlich Objekten zugeordnet sein.
 */
export const ALLGEMEINER_KONTAKT: Prisma.KontaktWhereInput = { fuerAlleObjekte: true };

/**
 * Kontakte, die nur ein Administrator ändert: allgemeine und solche ohne jeden Ort. Letztere entstehen mit dieser Fassung nicht
 * (src/server/kontakte/zuordnung.ts); schreibt sie die Fassung davor während eines Ausrollens, sehen Personen mit eingeschränkter
 * Sicht sie nicht, bis der Worker das Kennzeichen setzt.
 */
export const NUR_ADMIN_KONTAKT: Prisma.KontaktWhereInput = { OR: [ALLGEMEINER_KONTAKT, { mietverhaeltnisId: null, objekte: { none: {} } }] };

/**
 * Kontakte (Paket „kontakte“):
 * - lesen: am Mietverhältnis wie dessen Einheit; an Objekten, sobald eines davon lesbar ist (Hülle); allgemeine alle.
 * - ändern: am Mietverhältnis wie dessen Einheit; an Objekten mit dem Recht an mindestens einem UND wenn alle zugeordneten
 *   lesbar sind (sonst träfe die Änderung Objekte, von denen die Person nichts weiß); allgemeine nie, auch nicht über eine
 *   Zuordnung zu einem eigenen Objekt (nur Administratoren, die nie eingeschränkt sind).
 */
export function kontaktBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.KontaktWhereInput | undefined {
  if (!s.bereich) return undefined;
  const huellen = ids(s.bereich.huellen);
  const amMv = { mietverhaeltnis: { wohnungId: ids(s.bereich.wohnungen[recht]) } };
  if (recht === "lesen") return { OR: [{ objekte: { some: { wohnobjektId: huellen } } }, amMv, ALLGEMEINER_KONTAKT] };
  return { OR: [{ AND: [{ fuerAlleObjekte: false }, { objekte: { some: { wohnobjektId: ids(s.bereich.objekte[recht]) } } }, { objekte: { every: { wohnobjektId: huellen } } }] }, amMv] };
}

/** Zuordnungen von Kontakten zu Objekten, die die Person nennen darf (Hülle): Fremde Objekte eines Kontakts bleiben ungenannt. */
export function kontaktObjektBedingung(s: Sicht): Prisma.KontaktObjektWhereInput | undefined {
  return s.bereich ? { wohnobjektId: ids(s.bereich.huellen) } : undefined;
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

/**
 * Ausgehende E-Mails (Paket „mailversand“): wie ihr Bezug – Mietverhältnis, Schaden, beantwortete E-Mail, Einheit bzw. Objekt des Dokuments.
 * E-Mails an Interessenten verlangen auch zum Lesen das Änderungsrecht, wie Mietangebot und Vertragsentwurf selbst. Testnachrichten und Mails, deren
 * Bezug gelöscht ist, sehen nur Personen mit uneingeschränkter Sicht.
 */
export function ausgehendeMailBedingung(s: Sicht, recht: OrtRecht = "lesen"): Prisma.AusgehendeMailWhereInput | undefined {
  if (!s.bereich) return undefined;
  return {
    OR: [
      { mietverhaeltnis: { wohnungId: ids(s.bereich.wohnungen[recht]) } },
      { schaden: objektOderWohnungBedingung(s, recht) },
      { email: emailBedingung(s, recht) },
      { interessent: { wohnungId: ids(s.bereich.wohnungen[recht === "lesen" ? "aendern" : recht]) } },
      { wohnungId: ids(s.bereich.wohnungen[recht]) },
      { wohnobjektId: ids(s.bereich.objekte[recht]) },
    ],
  };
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
