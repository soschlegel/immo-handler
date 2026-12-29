// Unterschriebene Exemplare, Nachträge und Anlagen zum Mietvertrag (Paket „vertrag“). Reine Funktionen.
//
// Zustand eines Vertrags (gerechnet, nie gespeichert – so fällt er beim Löschen des Dokuments von selbst zurück):
//  - „entwurf“: noch nicht erzeugt.
//  - „erzeugt“: erzeugt (bzw. extern erstellt), ohne Exemplar – oder das verknüpfte Dokument wurde gelöscht
//    (`dokumentGeloescht`: sichtbarer Hinweis, nie still).
//  - „teilweise“: Exemplar mit Dokument, aber nur eine Seite angekreuzt. Kein eigener gespeicherter Zustand: Der
//    Vertrag gilt weiter als „erzeugt“ (Erinnerung bleibt), angezeigt wird „teilweise unterschrieben“.
//  - „unterschrieben“: Exemplar mit Dokument, Vermieter und Mieter angekreuzt.
//  Beispiel: erzeugt am 01.12.2026, Exemplar vom 05.12.2026 nur „Mieter“ → „teilweise“; „Vermieter“ dazu → „unterschrieben“;
//  Dokument gelöscht → „erzeugt“ mit Hinweis „Das unterschriebene Exemplar wurde gelöscht“.
//
// Datum der Unterschrift: Pflicht, nicht nach heute (Berliner Kalendertag). Bewusst keine Untergrenze „nicht vor dem
// Erzeugen“: Wird ein Vertrag wegen eines Tippfehlers neu erzeugt, liegt die Unterschrift auf dem Papier oft vor dem
// neuen PDF; eine harte Grenze verhinderte dann eine wahre Angabe. Liegt das Datum vor dem Erzeugen, zeigt die Seite
// nur einen Hinweis (`vorDemErzeugen`).
//
// Erinnerung „noch nicht unterschrieben“ (`unterschriftErinnerung`, je Mietverhältnis höchstens eine):
//  - maßgeblich ist der zuletzt erzeugte Vertrag des Mietverhältnisses (ältere gelten als ersetzt);
//  - ab dem 14. Tag nach dem Erzeugen (Tag des Erzeugens + 14), solange er nicht „unterschrieben“ ist;
//  - nicht, wenn die Erinnerung am Vertrag abgeschaltet ist, das Mietverhältnis beendet ist (Ende vor heute) oder am
//    Mietverhältnis ein extern erstellter Vertrag als unterschrieben gekennzeichnet ist (anderer Vertrag gilt);
//  - liegt am Mietverhältnis ein anderes Dokument der Kategorie Mietvertrag, das nach dem Erzeugen abgelegt wurde
//    (nicht das erzeugte PDF, noch nicht verknüpft), dann statt „fehlt“ der mildere Hinweis „verknüpfen“ mit dem
//    neuesten dieser Dokumente als Vorschlag.
//  Beispiel: erzeugt 01.12.2026 → ab 15.12.2026 „fehlt“; am 10.12.2026 ein Scan „Mietvertrag“ abgelegt → „verknüpfen“
//  mit diesem Scan; Mietende 30.11.2026 → nichts.

import { TAG_MS, heute as heuteBerlin } from "@/lib/datum";

export const ERINNERUNG_NACH_TAGEN = 14;

export const VERTRAGSDOKUMENT_ARTEN = ["VERTRAG", "NACHTRAG", "ANLAGE", "SONSTIGES"] as const;
/** AUFHEBUNG (Paket „kuendigung“): Exemplar eines Aufhebungsvertrags; nicht wählbar, sondern durch den Vertrag bestimmt */
export type VertragsdokumentArt = (typeof VERTRAGSDOKUMENT_ARTEN)[number] | "AUFHEBUNG";
/** Arten, die neben dem Vertrag angehängt werden (Nachträge erzeugt die App nicht selbst). */
export const WEITERE_ARTEN = ["NACHTRAG", "ANLAGE", "SONSTIGES"] as const;

export const ART_BEZEICHNUNG: Record<VertragsdokumentArt, string> = {
  VERTRAG: "Mietvertrag (unterschrieben)",
  NACHTRAG: "Nachtrag zum Mietvertrag",
  ANLAGE: "Anlage zum Mietvertrag",
  SONSTIGES: "Sonstiges zum Mietvertrag",
  AUFHEBUNG: "Aufhebungsvertrag (unterschrieben)",
};

export type VertragsZustand = "entwurf" | "erzeugt" | "teilweise" | "unterschrieben";

export const ZUSTAND_TEXT: Record<VertragsZustand, string> = {
  entwurf: "Entwurf",
  erzeugt: "erzeugt",
  teilweise: "teilweise unterschrieben",
  unterschrieben: "unterschrieben",
};

/** Wie das erzeugte PDF heißt: Mit Unterschriftsbild (Paket „vertragpdf“) wäre „ohne Unterschrift“ falsch; unterschrieben ist es damit nicht. */
export const fassungText = (mitBild: boolean | null | undefined) => (mitBild ? "Fassung mit Unterschriftsbild des Vermieters" : "Fassung ohne Unterschrift");

export interface ExemplarAngabe {
  dokumentId: string | null;
  vermieterUnterschrieben: boolean;
  mieterUnterschrieben: boolean;
}

/** Zustand aus Status des Entwurfs (null = extern erstellter Vertrag) und dem verknüpften Exemplar. */
export function vertragsZustand(
  status: "ENTWURF" | "ERZEUGT" | null,
  exemplar: ExemplarAngabe | null,
): { zustand: VertragsZustand; dokumentGeloescht: boolean } {
  if (status === "ENTWURF") return { zustand: "entwurf", dokumentGeloescht: false };
  if (!exemplar) return { zustand: "erzeugt", dokumentGeloescht: false };
  if (!exemplar.dokumentId) return { zustand: "erzeugt", dokumentGeloescht: true };
  const beide = exemplar.vermieterUnterschrieben && exemplar.mieterUnterschrieben;
  return { zustand: beide ? "unterschrieben" : "teilweise", dokumentGeloescht: false };
}

export const MELDUNG_DATUM_ZUKUNFT = "Das Datum der Unterschrift darf nicht in der Zukunft liegen.";
export const MELDUNG_SEITE = "Bitte mindestens eine Seite ankreuzen, die unterschrieben hat.";

/** Meldung zum Datum der Unterschrift oder null. */
export function pruefeUnterschriftDatum(datum: Date, heute: Date): string | null {
  return datum.getTime() > heute.getTime() ? MELDUNG_DATUM_ZUKUNFT : null;
}

/** Berliner Kalendertag eines Zeitpunkts (00:00 UTC). */
export function tagVon(zeitpunkt: Date): Date {
  return heuteBerlin(zeitpunkt);
}

/** Liegt die Unterschrift vor dem Tag des Erzeugens? (nur Hinweis) */
export function vorDemErzeugen(unterschriebenAm: Date, erzeugtAm: Date | null): boolean {
  return erzeugtAm !== null && unterschriebenAm.getTime() < tagVon(erzeugtAm).getTime();
}

/** „Vermieter (A, B) und Mieter (C)“ bzw. „nur Mieter (C)“; ohne Namen nur die Seiten. */
export function unterzeichnerText(
  e: { vermieterUnterschrieben: boolean; mieterUnterschrieben: boolean },
  namen: { vermieter: string[]; mieter: string[] } = { vermieter: [], mieter: [] },
): string {
  const seite = (titel: string, n: string[]) => (n.length > 0 ? `${titel} (${n.join(", ")})` : titel);
  const v = seite("Vermieter", namen.vermieter);
  const m = seite("Mieter", namen.mieter);
  if (e.vermieterUnterschrieben && e.mieterUnterschrieben) return `${v} und ${m}`;
  if (e.vermieterUnterschrieben) return `nur ${v}`;
  if (e.mieterUnterschrieben) return `nur ${m}`;
  return "niemand";
}

export interface ErinnerungsVertrag {
  id: string;
  erzeugtAm: Date;
  /** generiertes PDF (zählt nie als Kandidat) */
  dokumentId: string | null;
  abgeschaltet: boolean;
  exemplar: ExemplarAngabe | null;
}

export interface ErinnerungsMietverhaeltnis {
  ende: Date | null;
  /** erzeugte Verträge (Status ERZEUGT mit erzeugtAm) */
  vertraege: ErinnerungsVertrag[];
  /** ein extern erstellter Vertrag ist als (vollständig) unterschrieben gekennzeichnet */
  externUnterschrieben: boolean;
  /** Dokumente der Kategorie Mietvertrag am Mietverhältnis, die noch nicht verknüpft sind */
  mietvertragsDokumente: { id: string; erstelltAm: Date }[];
}

export type UnterschriftErinnerung =
  | { art: "fehlt"; vertragId: string; stichtag: Date }
  | { art: "verknuepfen"; vertragId: string; stichtag: Date; dokumentId: string }
  | null;

/** Der zuletzt erzeugte Vertrag (bei gleichem Zeitpunkt die kleinere Id). */
export function massgeblicherVertrag<T extends { id: string; erzeugtAm: Date }>(vertraege: readonly T[]): T | null {
  let best: T | null = null;
  for (const v of vertraege) {
    if (!best || v.erzeugtAm.getTime() > best.erzeugtAm.getTime() || (v.erzeugtAm.getTime() === best.erzeugtAm.getTime() && v.id < best.id)) best = v;
  }
  return best;
}

/** Erinnerung „noch nicht unterschrieben“ bzw. „verknüpfen?“ für ein Mietverhältnis (Regeln im Dateikopf). */
export function unterschriftErinnerung(mv: ErinnerungsMietverhaeltnis, heute: Date): UnterschriftErinnerung {
  if (mv.ende !== null && mv.ende.getTime() < heute.getTime()) return null;
  if (mv.externUnterschrieben) return null;
  const v = massgeblicherVertrag(mv.vertraege);
  if (!v || v.abgeschaltet) return null;
  if (vertragsZustand("ERZEUGT", v.exemplar).zustand === "unterschrieben") return null;
  const stichtag = new Date(tagVon(v.erzeugtAm).getTime() + ERINNERUNG_NACH_TAGEN * TAG_MS);
  if (heute.getTime() < stichtag.getTime()) return null;
  const kandidat = mv.mietvertragsDokumente
    .filter((d) => d.id !== v.dokumentId && d.erstelltAm.getTime() > v.erzeugtAm.getTime())
    .sort((a, b) => b.erstelltAm.getTime() - a.erstelltAm.getTime() || (a.id < b.id ? -1 : 1))[0];
  return kandidat ? { art: "verknuepfen", vertragId: v.id, stichtag, dokumentId: kandidat.id } : { art: "fehlt", vertragId: v.id, stichtag };
}

export interface GeltendKandidat {
  id: string;
  art: VertragsdokumentArt;
  dokumentId: string | null;
  vermieterUnterschrieben: boolean;
  mieterUnterschrieben: boolean;
  unterschriebenAm: Date;
  erstelltAm: Date;
}

/**
 * Geltender, unterschriebener Vertrag eines Mietverhältnisses (Punkt 6): unter den Exemplaren der Art VERTRAG mit
 * Dokument und beiden Seiten das mit dem spätesten Datum der Unterschrift (bei gleichem Datum das zuletzt angelegte).
 * Gleich, ob von der App erzeugt oder extern erstellt.
 */
export function geltenderVertrag<T extends GeltendKandidat>(eintraege: readonly T[]): T | null {
  let best: T | null = null;
  for (const e of eintraege) {
    if (e.art !== "VERTRAG" || vertragsZustand("ERZEUGT", e).zustand !== "unterschrieben") continue;
    const t = e.unterschriebenAm.getTime();
    if (!best || t > best.unterschriebenAm.getTime() || (t === best.unterschriebenAm.getTime() && e.erstelltAm.getTime() > best.erstelltAm.getTime())) best = e;
  }
  return best;
}

/** Titel eines neu hochgeladenen Dokuments (Kategorie Mietvertrag). */
export function exemplarTitel(art: VertragsdokumentArt, bezeichnung: string | null): string {
  if (art === "VERTRAG" || art === "AUFHEBUNG") return ART_BEZEICHNUNG[art];
  const kurz = { NACHTRAG: "Nachtrag", ANLAGE: "Anlage", SONSTIGES: "Zum Mietvertrag" }[art];
  return `${kurz}: ${bezeichnung ?? ""}`.trim().slice(0, 200);
}

/**
 * Großer Leerzustand „Noch kein Mietvertrag erstellt“ am Mietverhältnis (Paket „ansicht“)? Nur ohne jeden Vertrag. Beispiel: vom Voreigentümer
 * übernommener Vertrag, als extern gekennzeichnet (auch erst teilweise unterschrieben) → kein Leerzustand, nur der kleine Knopf
 * „Mietvertrag erstellen“.
 */
export function zeigtVertragsLeerzustand(p: { eintraege: number; extern: boolean; geltend: boolean }): boolean {
  return p.eintraege === 0 && !p.extern && !p.geltend;
}
