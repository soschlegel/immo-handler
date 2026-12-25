// Ort von Darlehen und Buchungen: genau eines von Wohnobjekt oder Wohnung. Wird beim Anlegen gelesen
// (Formular: `ort` = „wohnung:id“; REST/MCP: `wohnobjektId` oder `wohnungId`) und ist danach fest.

import { verweisGewechselt } from "@/lib/dokumente/verweis";
import { ortGibtEsNicht } from "@/lib/dokument-ort";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db as dbStandard, type db, type Tx } from "@/server/db";

export type FinanzOrtArt = "wohnobjekt" | "wohnung";

export interface FinanzOrt {
  art: FinanzOrtArt;
  id: string;
}

export const MELDUNG_FINANZ_ORT = "Bitte genau einen Ort angeben: Wohnobjekt oder Einheit.";

function gueltigeId(wert: unknown): string | null {
  return typeof wert === "string" && /^[A-Za-z0-9_-]{1,50}$/.test(wert.trim()) ? wert.trim() : null;
}

const gesetzt = (w: unknown) => w !== undefined && w !== null && w !== "";

/** Ort aus `ort` („wohnobjekt:id“ | „wohnung:id“) oder `wohnobjektId` / `wohnungId`; genau eine Angabe. */
export function leseFinanzOrt(eingabe: unknown): FinanzOrt {
  const e = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const kandidaten: { art: FinanzOrtArt; wert: unknown }[] = [];
  if (gesetzt(e.ort)) {
    const [art, id, ...rest] = typeof e.ort === "string" ? e.ort.split(":") : [];
    if ((art === "wohnobjekt" || art === "wohnung") && rest.length === 0) kandidaten.push({ art, wert: id });
    else kandidaten.push({ art: "wohnung", wert: null });
  }
  if (gesetzt(e.wohnobjektId)) kandidaten.push({ art: "wohnobjekt", wert: e.wohnobjektId });
  if (gesetzt(e.wohnungId)) kandidaten.push({ art: "wohnung", wert: e.wohnungId });
  const id = kandidaten.length === 1 ? gueltigeId(kandidaten[0].wert) : null;
  if (!id) throw new EingabeFehler({ ort: MELDUNG_FINANZ_ORT }, MELDUNG_FINANZ_ORT);
  return { art: kandidaten[0].art, id };
}

export function finanzOrtFelder(ort: FinanzOrt): { wohnobjektId: string | null; wohnungId: string | null } {
  return ort.art === "wohnobjekt" ? { wohnobjektId: ort.id, wohnungId: null } : { wohnobjektId: null, wohnungId: ort.id };
}

export function finanzOrtVon(x: { wohnobjektId: string | null; wohnungId: string | null }): FinanzOrt {
  return x.wohnobjektId ? { art: "wohnobjekt", id: x.wohnobjektId } : { art: "wohnung", id: x.wohnungId as string };
}

/** Meldung, wenn der Ort fehlt oder außerhalb des Bereichs liegt (404). */
export function ortFehltMeldung(ort: FinanzOrt): string {
  return ortGibtEsNicht(ort.art);
}

/** Arten von Orten bzw. Zielen, deren Existenz die Dienste vor dem Anlegen oder Umhängen prüfen. */
export type OrtArt = "hausverwaltung" | "wohnobjekt" | "wohnung" | "mietverhaeltnis" | "abrechnung";

/** Gibt es den Eintrag? Eine Stelle für „Ort existiert“ (Paket „pflege3“); die Meldung wählt der Aufrufer. */
export async function ortExistiert(tx: Tx | typeof db, art: OrtArt, id: string): Promise<boolean> {
  const where = { where: { id }, select: { id: true } } as const;
  const gefunden =
    art === "hausverwaltung"
      ? await tx.hausverwaltung.findUnique(where)
      : art === "wohnobjekt"
        ? await tx.wohnobjekt.findUnique(where)
        : art === "wohnung"
          ? await tx.wohnung.findUnique(where)
          : art === "mietverhaeltnis"
            ? await tx.mietverhaeltnis.findUnique(where)
            : await tx.abrechnung.findUnique(where);
  return gefunden !== null;
}

/** Prüft, dass der Ort existiert; wirft NichtGefundenFehler. */
export async function pruefeFinanzOrt(tx: Tx | typeof db, ort: FinanzOrt): Promise<void> {
  if (!(await ortExistiert(tx, ort.art, ort.id))) {
    throw new NichtGefundenFehler(ortFehltMeldung(ort));
  }
}

/** Ort existiert und liegt im Bereich der Person mit diesem Recht (Paket „pflege3“: vorher in jedem Finanz-Dienst). */
export async function verlangeFinanzOrt(akteur: Akteur, ort: FinanzOrt, recht: "lesen" | "aendern", tx: Tx | typeof db = dbStandard): Promise<void> {
  await pruefeFinanzOrt(tx, ort);
  await verlangeOrt(akteur, finanzOrtFelder(ort), recht, ortFehltMeldung(ort));
}

export const MELDUNG_BELEG_FREMD = "Dieser Beleg gehört nicht zu diesem Ort.";

/**
 * Beleg am selben Ort (unbekannte Ids gelten als „gehört nicht dazu“; ohne Ort genügt, dass es ihn gibt). Geprüft wird nur ein
 * neu gewählter oder gewechselter Beleg; der gespeicherte bleibt, auch wenn das Dokument inzwischen woanders liegt.
 */
export async function pruefeBeleg(tx: Tx, ort: FinanzOrt | null, neu: string | null | undefined, gespeichert: string | null = null) {
  if (!verweisGewechselt(neu, gespeichert)) return;
  const dok = await tx.dokument.findFirst({ where: { id: neu, ...(ort ? belegBedingung(ort) : {}) }, select: { id: true } });
  if (!dok) throw new EingabeFehler({ dokumentId: MELDUNG_BELEG_FREMD });
}

/** Prisma-Bedingung „Dokument gehört zum Ort“: Belege einer Buchung (siehe buchungen.ts). */
export function belegBedingung(ort: FinanzOrt) {
  return ort.art === "wohnobjekt"
    ? { wohnobjektId: ort.id }
    : {
        OR: [
          { wohnungId: ort.id },
          { mietverhaeltnis: { wohnungId: ort.id } },
          { abrechnung: { wohnungId: ort.id } },
        ],
      };
}
