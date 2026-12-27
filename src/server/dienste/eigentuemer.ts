// Eigentümer bzw. Vermieter (Paket „eigentuemer“): Lesen ab VIEWER (ohne Steuer-ID), Anlegen, Ändern und Löschen
// nur ADMIN über die Web-Sitzung – Teil 2 (Zugang für Eigentümer) hängt Rechte an die Zuordnung, deshalb ändert sie
// kein Key und kein Bearbeiter. Die Steuer-ID liegt nur verschlüsselt vor (secret-box, eigener Zweck), steht nie in
// Listen, Antworten für REST/MCP, Suche oder AuditLog und ist nur für ADMIN einzeln abrufbar.

import { z } from "zod";
import { basispunkteAus } from "@/lib/eigentum";
import type { Personenart } from "@/lib/schreiben/form";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { eigentuemerBedingung, eigentumsanteilBedingung, handeltFuer, ladeSicht, undBereich, type Sicht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { entschluesseln, verschluesseln } from "@/server/secret-box";
import { raeumeDateiAuf } from "./dokument-ablage";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { optText } from "./schemata";
import { vermieterSchema } from "./vermieterangaben";

const UNBEKANNT = "Diesen Eigentümer gibt es nicht.";
const ZWECK_STEUER_ID = "eigentuemer-steuer-id";

const eigentuemerSchema = vermieterSchema.extend({
  steuerId: optText(50),
  /** „ja“: hinterlegte Steuer-ID entfernen (ein leeres Feld behält sie) */
  steuerIdEntfernen: z.unknown().optional().transform((w) => w === "ja" || w === true),
  notiz: optText(2000),
});

/** Felder, die alle Lesenden sehen (ohne Steuer-ID). */
const AUSWAHL = {
  id: true,
  version: true,
  name: true,
  personenart: true,
  anschrift: true,
  vertretenDurch: true,
  email: true,
  telefon: true,
  iban: true,
  kontoinhaber: true,
  bank: true,
  notiz: true,
  erstelltAm: true,
  geaendertAm: true,
} as const;

/** Was ins AuditLog darf: Name, ob Bankverbindung und Steuer-ID hinterlegt sind – nie deren Inhalt. */
function auditDetails(d: { name: string; iban: string | null }, steuerId: string) {
  return { name: d.name, bankverbindung: d.iban ? "hinterlegt" : "keine", steuerId };
}

/**
 * Eingeschränkte Sicht (Paket „zugang“): von Eigentümern, für die die Person nicht handelt, nur Name (und Anteile an
 * Orten des Bereichs) – Anschrift, Kontakt, Bankverbindung und Notiz bleiben leer. Die Notiz liest nur ADMIN über die
 * Web-Sitzung (Paket „sicher“; über Keys, REST und MCP nie), wie die Steuer-ID.
 */
function nurName<T extends { id: string; personenart: Personenart | null; anschrift: string; vertretenDurch: string | null; email: string | null; telefon: string | null; iban: string | null; kontoinhaber: string | null; bank: string | null; notiz: string | null }>(akteur: Akteur, s: Sicht, e: T): T & { nurName: boolean } {
  if (handeltFuer(s, e.id)) return { ...e, notiz: darfVerwalten(akteur) ? e.notiz : null, nurName: false };
  return { ...e, personenart: null, anschrift: "", vertretenDurch: null, email: null, telefon: null, iban: null, kontoinhaber: null, bank: null, notiz: null, nurName: true };
}

/** Liste für Seite, Auswahlfelder und Schnittstellen: ohne Steuer-ID, mit Zahl der Anteile (im Bereich). */
export async function listeEigentuemer(akteur: Akteur) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  const anteile = eigentumsanteilBedingung(s);
  const liste = await db.eigentuemer.findMany({
    where: eigentuemerBedingung(s),
    select: { ...AUSWAHL, _count: { select: { anteile: anteile ? { where: anteile } : true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return liste.map(({ _count, ...e }) => ({ ...nurName(akteur, s, e), anteile: _count.anteile }));
}

/** Ein Eigentümer mit seinen Anteilen an Wohnobjekten und Einheiten; ohne Steuer-ID, nur ob sie hinterlegt ist. */
export async function holeEigentuemer(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  const e = await db.eigentuemer.findFirst({
    where: undBereich({ id }, eigentuemerBedingung(s)),
    select: {
      ...AUSWAHL,
      steuerIdVerschluesselt: true,
      anteile: {
        where: eigentumsanteilBedingung(s),
        select: {
          anteilProzent: true,
          wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true } },
          wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  const { steuerIdVerschluesselt, anteile, ...rest } = e;
  const ansicht = nurName(akteur, s, rest);
  return {
    ...ansicht,
    steuerIdHinterlegt: !ansicht.nurName && steuerIdVerschluesselt !== null,
    objekte: anteile
      .filter((a) => a.wohnobjekt)
      .map((a) => ({ basispunkte: basispunkteAus(a.anteilProzent), wohnobjekt: a.wohnobjekt! }))
      .sort((a, b) => a.wohnobjekt.name.localeCompare(b.wohnobjekt.name, "de")),
    einheiten: anteile
      .filter((a) => a.wohnung)
      .map((a) => ({ basispunkte: basispunkteAus(a.anteilProzent), wohnung: a.wohnung! }))
      .sort((a, b) => `${a.wohnung.wohnobjekt.name} ${a.wohnung.bezeichnung}`.localeCompare(`${b.wohnung.wohnobjekt.name} ${b.wohnung.bezeichnung}`, "de")),
  };
}

/** Die Steuer-ID im Klartext (nur ADMIN über die Web-Sitzung, für die Detailseite). */
export async function holeEigentuemerSteuerId(akteur: Akteur, id: string): Promise<string | null> {
  verlangeVerwalten(akteur);
  const e = await db.eigentuemer.findUnique({ where: { id }, select: { steuerIdVerschluesselt: true } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  if (!e.steuerIdVerschluesselt) return null;
  try {
    return entschluesseln(e.steuerIdVerschluesselt, ZWECK_STEUER_ID);
  } catch {
    throw new RegelFehler("Die Steuer-ID lässt sich nicht entschlüsseln (Schlüssel geändert?). Bitte neu eingeben.");
  }
}

export async function legeEigentuemerAn(akteur: Akteur, eingabe: unknown) {
  verlangeVerwalten(akteur);
  const { steuerId, steuerIdEntfernen, ...daten } = pruefe(eigentuemerSchema, eingabe);
  void steuerIdEntfernen; // beim Anlegen ohne Bedeutung
  return db.$transaction(async (tx) => {
    const e = await tx.eigentuemer.create({
      data: { ...daten, steuerIdVerschluesselt: steuerId ? verschluesseln(steuerId, ZWECK_STEUER_ID) : null },
      select: AUSWAHL,
    });
    await auditEintrag(tx, akteur, "anlegen", "Eigentuemer", e.id, auditDetails(daten, steuerId ? "hinterlegt" : "keine"));
    return e;
  });
}

export async function aendereEigentuemer(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeVerwalten(akteur);
  const version = pruefeVersion(baseVersion);
  const { steuerId, steuerIdEntfernen, ...daten } = pruefe(eigentuemerSchema, eingabe);
  const steuer = steuerId
    ? { steuerIdVerschluesselt: verschluesseln(steuerId, ZWECK_STEUER_ID) }
    : steuerIdEntfernen
      ? { steuerIdVerschluesselt: null }
      : {};
  return db.$transaction(async (tx) => {
    const { count } = await tx.eigentuemer.updateMany({ where: { id, version }, data: { ...daten, ...steuer, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.eigentuemer.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    const steuerText = steuerId ? "geändert" : steuerIdEntfernen ? "entfernt" : "unverändert";
    await auditEintrag(tx, akteur, "aendern", "Eigentuemer", id, auditDetails(daten, steuerText));
    return tx.eigentuemer.findUniqueOrThrow({ where: { id }, select: AUSWAHL });
  });
}

/**
 * Für die Rückfrage beim Löschen: Zahl der Zugänge (Personen), deren Bereich über diesen Eigentümer läuft und mit ihm
 * entfällt (Verknüpfung per Cascade). Nur für Administratoren wie das Löschen selbst.
 */
export async function zugaengeZumEigentuemer(akteur: Akteur, id: string): Promise<number> {
  verlangeVerwalten(akteur);
  const e = await db.eigentuemer.findUnique({ where: { id }, select: { _count: { select: { zugaenge: true } } } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  return e._count.zugaenge;
}

/** Löschen nur ohne Anteile (sonst klare Meldung, wo er noch eingetragen ist). */
export async function loescheEigentuemer(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  const bild = await db.$transaction(async (tx) => {
    const e = await tx.eigentuemer.findUnique({ where: { id }, select: { name: true, _count: { select: { anteile: true, zugaenge: true } } } });
    if (!e) throw new NichtGefundenFehler(UNBEKANNT);
    if (e._count.anteile > 0) {
      const n = e._count.anteile;
      throw new RegelFehler(
        `Der Eigentümer kann nicht gelöscht werden: Er ist noch an ${n === 1 ? "einem Ort" : `${n} Orten`} eingetragen. Bitte dort zuerst die Anteile ändern.`,
      );
    }
    // Paket „unterschrift“: Der Datensatz des Bilds geht mit (Cascade), die Datei danach.
    const u = await tx.unterschriftsbild.findUnique({ where: { eigentuemerId: id }, select: { sha256: true } });
    await tx.eigentuemer.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Eigentuemer", id, {
      name: e.name,
      ...(e._count.zugaenge > 0 ? { zugaengeOhneBereich: e._count.zugaenge } : {}),
      ...(u ? { unterschriftsbild: "gelöscht" } : {}),
    });
    return u;
  });
  if (bild) await raeumeDateiAuf(bild.sha256);
}
