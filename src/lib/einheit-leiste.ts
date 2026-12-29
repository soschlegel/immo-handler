// Kopfzeile je Wohnung (Paket „kopfzeile“): dieselbe Leiste über Einheit, Mietverhältnis, Mietvertrag, Neuvermietung und Interessent samt
// ihren Unterseiten. Hier stehen die Regeln als reine Funktionen; geladen wird in src/server/dienste/einheit-leiste.ts.
//
// - Mietverhältnis: Steht man auf einem bestimmten (auch über Vertrag, Übergabe, Interessent oder Neuvermietung), gilt dieses. Sonst das
//   laufende, sonst das nächste künftige, sonst das letzte – das letzte nicht, solange die Einheit selbst genutzt ist.
// - Ein Ziel, das es nicht gibt, zeigt den nächsten Schritt, wenn er zum Stand passt und die Person ihn gehen darf; sonst fehlt es.
// - Am Interessenten und an der Neuvermietung führt „Alle Interessenten“ zur Liste; sehen darf sie jede Person der Verwaltung, außer die Ansicht
//   blendet den Bereich aus.
// - Außerhalb des Bestands (Kaufkandidat, verworfen) gibt es kein Mietkonto und keine Schritte zum Anlegen.

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { zeigt, type Ansicht } from "./ansicht/bereiche";
import { formatiereDatum } from "./datum";
import { neuvermietungPasst } from "./hervorhebung";
import { mvReiterHref } from "./mietverhaeltnis-reiter";
import { einheitText } from "./nutzung";
import { aktuelles, mietStatus, type Zeitraum } from "./zeitraum";

/** Seiten, die zu genau einer Einheit gehören: Ordner unter src/app/(app), jeweils mit `[id]/layout.tsx`. */
export const LEISTEN_SEITEN = [
  // Ein Eintrag je Zeile.
  "wohnungen",
  "mietverhaeltnisse",
  "mietvertraege",
  "aufhebungsvertraege",
  "uebergaben",
  "neuvermietungen",
  "interessenten",
] as const;
export type LeistenSeite = (typeof LEISTEN_SEITEN)[number];

/** Geschwister von `[id]`, die keine Id sind (/interessenten/neu). */
const KEINE_ID = new Set(["neu", "alle", "links"]);

/** Seitenart und Id einer Adresse mit Leiste (auch auf Unterseiten), sonst null. */
export function leistenSeite(pfad: string): { seite: LeistenSeite; id: string } | null {
  const [ordner, id] = pfad.split("/").filter(Boolean);
  const seite = LEISTEN_SEITEN.find((s) => s === ordner);
  return seite && id && !KEINE_ID.has(id) ? { seite, id } : null;
}

export type LeistenZielId = "wohnung" | "mieter" | "mietvertrag" | "mietkonto" | "neuvermietung" | "interessent";

export interface LeistenZiel {
  id: LeistenZielId;
  text: string;
  href: string;
  /** gedämpft dahinter: „bis 31.03.2025“, „abgeschlossen“ */
  zusatz?: string;
  /** gibt es noch nicht: Das Ziel ist der Schritt zum Anlegen */
  neu?: boolean;
}

export interface EinheitLeisteDaten {
  einheit: { id: string; bezeichnung: string };
  objekt: { id: string; name: string };
  ziele: LeistenZiel[];
  /** Verweis auf die Liste, wenn es weitere Mietverhältnisse gibt */
  alleMieter: { anzahl: number; href: string } | null;
  /** Zurück zur Liste der Interessenten; nur am Interessenten und an der Neuvermietung (Paket „feinschliff“) */
  alleInteressenten: { href: string } | null;
}

export interface LeistenMietverhaeltnis extends Zeitraum {
  id: string;
  /** Namen der Mieter */
  mieter: string[];
  /** Vertrag, den die Leiste öffnet: Seite des Vertrags oder „im Reiter“ (extern erstellt bzw. ohne Recht auf die Vertragsseite) */
  vertrag: { id: string } | "reiter" | null;
  /** abgeschlossene Neuvermietung, aus der es entstand */
  herkunft: { id: string } | null;
}

export interface LeistenAngaben {
  einheit: { id: string; bezeichnung: string; art: string };
  objekt: { id: string; name: string };
  /** Objekt im Bestand (kein Kaufkandidat, nicht verworfen) */
  bestand: boolean;
  /** Person darf hier in der Web-Oberfläche ändern */
  bearbeiten: boolean;
  mietverhaeltnisse: LeistenMietverhaeltnis[];
  selbstnutzungen: Zeitraum[];
  /** laufende Neuvermietung der Einheit */
  offeneNeuvermietung: { id: string } | null;
  /** Was die Seite festlegt */
  hier: {
    mietverhaeltnisId?: string | null;
    neuvermietung?: { id: string; offen: boolean } | null;
    interessent?: { id: string; name: string } | null;
  };
}

/** Mietverhältnis der Leiste ohne Vorgabe der Seite: laufend, sonst das nächste künftige, sonst das letzte. */
export function waehleMietverhaeltnis<T extends Zeitraum>(liste: readonly T[], selbstnutzungen: readonly Zeitraum[], heute: Date): T | null {
  const laufend = aktuelles([...liste], heute);
  if (laufend) return laufend;
  const nachBeginn = [...liste].sort((a, b) => a.beginn.getTime() - b.beginn.getTime());
  const kuenftig = nachBeginn.find((m) => mietStatus(m, heute) === "kuenftig");
  if (kuenftig) return kuenftig;
  return aktuelles([...selbstnutzungen], heute) ? null : (nachBeginn.at(-1) ?? null);
}

function mieterZiel(mv: LeistenMietverhaeltnis, heute: Date): LeistenZiel {
  const stand = mietStatus(mv, heute);
  const zusatz = stand === "kuenftig" ? `ab ${formatiereDatum(mv.beginn)}` : stand === "frueher" && mv.ende ? `bis ${formatiereDatum(mv.ende)}` : undefined;
  return { id: "mieter", text: mv.mieter.length ? `Mieter: ${mv.mieter.join(", ")}` : "Mietverhältnis", href: mvReiterHref(mv.id, "uebersicht"), zusatz };
}

function vertragsZiel(a: LeistenAngaben, mv: LeistenMietverhaeltnis, heute: Date): LeistenZiel | null {
  const imReiter = mvReiterHref(mv.id, "vertrag");
  if (mv.vertrag) return { id: "mietvertrag", text: "Mietvertrag", href: mv.vertrag === "reiter" ? imReiter : `/mietvertraege/${mv.vertrag.id}` };
  // Für Stellplätze gibt es keinen Mustertext, für beendete Mietverhältnisse keinen Anlass mehr.
  if (!a.bearbeiten || !a.bestand || a.einheit.art === "STELLPLATZ" || mietStatus(mv, heute) === "frueher") return null;
  return { id: "mietvertrag", text: "Mietvertrag erstellen", href: imReiter, neu: true };
}

function neuvermietungsZiel(a: LeistenAngaben, mv: LeistenMietverhaeltnis | null): LeistenZiel | null {
  const zu = (id: string, offen: boolean): LeistenZiel => ({ id: "neuvermietung", text: "Neuvermietung", href: `/neuvermietungen/${id}`, zusatz: offen ? undefined : "abgeschlossen" });
  if (a.hier.neuvermietung) return zu(a.hier.neuvermietung.id, a.hier.neuvermietung.offen);
  if (a.offeneNeuvermietung) return zu(a.offeneNeuvermietung.id, true);
  if (a.bearbeiten && a.bestand && neuvermietungPasst([...a.mietverhaeltnisse, ...a.selbstnutzungen]))
    return { id: "neuvermietung", text: "Neuvermietung beginnen", href: `${einheitReiterHref(a.einheit.id, "vermietung")}&formular=neuvermietung-neu`, neu: true };
  return mv?.herkunft ? zu(mv.herkunft.id, false) : null;
}

/** Ziele der Leiste in fester Reihenfolge; Bereiche, die in der Ansicht der Person ausgeblendet sind, fehlen. */
export function baueEinheitLeiste(a: LeistenAngaben, ansicht: Ansicht, heute: Date): EinheitLeisteDaten {
  const sichtbar = (bereich: Parameters<typeof zeigt>[1]) => zeigt(ansicht, bereich);
  const vorgabe = a.mietverhaeltnisse.find((m) => m.id === a.hier.mietverhaeltnisId);
  const mv = sichtbar("mietverhaeltnisse") ? (vorgabe ?? waehleMietverhaeltnis(a.mietverhaeltnisse, a.selbstnutzungen, heute)) : null;
  const ziele: (LeistenZiel | null)[] = [
    { id: "wohnung", text: einheitText(a.einheit.art), href: `/wohnungen/${a.einheit.id}` },
    mv && mieterZiel(mv, heute),
    mv && sichtbar("mietvertraege") ? vertragsZiel(a, mv, heute) : null,
    mv && a.bestand && sichtbar("mietkonto") ? { id: "mietkonto", text: "Mietkonto", href: mvReiterHref(mv.id, "geld") } : null,
    sichtbar("interessenten") ? neuvermietungsZiel(a, mv) : null,
    a.hier.interessent && sichtbar("interessenten") ? { id: "interessent", text: `Interessent: ${a.hier.interessent.name}`, href: `/interessenten/${a.hier.interessent.id}` } : null,
  ];
  const weitere = sichtbar("mietverhaeltnisse") && a.mietverhaeltnisse.length > (mv ? 1 : 0);
  return {
    einheit: { id: a.einheit.id, bezeichnung: a.einheit.bezeichnung },
    objekt: a.objekt,
    ziele: ziele.filter((z) => z !== null),
    alleMieter: weitere ? { anzahl: a.mietverhaeltnisse.length, href: einheitReiterHref(a.einheit.id, "vermietung") } : null,
    alleInteressenten: (a.hier.interessent || a.hier.neuvermietung) && sichtbar("interessenten") ? { href: "/interessenten" } : null,
  };
}

const ZIEL_DER_SEITE: Record<LeistenSeite, LeistenZielId> = {
  wohnungen: "wohnung",
  mietverhaeltnisse: "mieter",
  mietvertraege: "mietvertrag",
  // Gehören zum Mietverhältnis, haben kein eigenes Ziel.
  aufhebungsvertraege: "mieter",
  uebergaben: "mieter",
  neuvermietungen: "neuvermietung",
  interessenten: "interessent",
};

/**
 * Markiertes Ziel zur offenen Adresse. `seite`: Das Ziel ist die Seite selbst, sonst nur ihr Bereich (Unterseite, anderer Reiter). Ein Ziel,
 * das ein Reiter des Mietverhältnisses ist (Mietkonto), gilt nur auf diesem Reiter.
 */
export function aktivesZiel(ziele: readonly LeistenZiel[], pfad: string, reiter: string | null): { id: LeistenZielId; seite: boolean } | null {
  const hier = leistenSeite(pfad);
  if (!hier) return null;
  const amReiter = reiter ? ziele.find((z) => z.href === `${pfad}?reiter=${reiter}`) : undefined;
  if (amReiter) return { id: amReiter.id, seite: true };
  const ziel = ziele.find((z) => z.id === ZIEL_DER_SEITE[hier.seite]);
  return ziel ? { id: ziel.id, seite: ziel.href === pfad } : null;
}
