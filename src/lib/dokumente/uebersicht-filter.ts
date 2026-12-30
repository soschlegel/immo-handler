// Filter der Liste „Alle Dokumente“ in der Adresse (Paket „dokumente“): lesen, Adresse bilden, Marken der aktiven. Reine Funktionen.

import { leseOrt, type Ort } from "@/lib/dokument-ort";
import { filterMarken, filterText, type FilterMarke } from "@/lib/filter-marken";
import type { OrtsOption } from "@/lib/orts-optionen";
import { KATEGORIE_BEZEICHNUNG } from "./kategorien";

export const DOKUMENTE_PFAD = "/dokumente";

/** Werte wie im Formular; leer = Filter nicht gesetzt. */
export interface UebersichtWerte {
  q: string;
  ort: string;
  kategorie: string;
  jahr: string;
  /** „1“: für Mieter freigegeben */
  mieter: string;
  /** „1“: ohne Belegdatum */
  ohnedatum: string;
  /** „mit“ oder „ohne“ Vorgang (Schaden, Aufgabe …; eine Abrechnung zählt mit) */
  vorgang: string;
  /** „1“: auch an Kaufkandidaten und verworfenen Objekten */
  kandidaten: string;
  /** „titel“ oder leer (Datum, neueste zuerst); kein Filter, bleibt aber erhalten */
  sortierung: string;
}

type Suche = Record<string, string | string[] | undefined>;

/** Unbekannte und ungültige Werte fallen weg, statt eine leere Liste zu ergeben. */
export function leseUebersichtWerte(suche: Suche): UebersichtWerte {
  const w = (name: string) => (typeof suche[name] === "string" ? (suche[name] as string).trim().slice(0, 200) : "");
  const an = (name: string) => (w(name) === "1" ? "1" : "");
  return {
    q: w("q"),
    ort: leseOrt({ ort: w("ort") }) ? w("ort") : "",
    kategorie: Object.hasOwn(KATEGORIE_BEZEICHNUNG, w("kategorie")) ? w("kategorie") : "",
    jahr: /^(19|20)\d\d$/.test(w("jahr")) ? w("jahr") : "",
    mieter: an("mieter"),
    ohnedatum: an("ohnedatum"),
    vorgang: ["mit", "ohne"].includes(w("vorgang")) ? w("vorgang") : "",
    kandidaten: an("kandidaten"),
    sortierung: w("sortierung") === "titel" ? "titel" : "",
  };
}

export function uebersichtHref(werte: Partial<UebersichtWerte>, seite = 1): string {
  const p = new URLSearchParams();
  for (const [name, wert] of Object.entries(werte)) if (wert) p.set(name, wert);
  if (seite > 1) p.set("seite", String(seite));
  return p.size > 0 ? `${DOKUMENTE_PFAD}?${p.toString()}` : DOKUMENTE_PFAD;
}

/** „Alle Dokumente“ von einem Ort aus: mit allem, was darunter liegt. */
export const alleDokumenteHref = (ort: Ort) => uebersichtHref({ ort: `${ort.art}:${ort.id}` });

export function uebersichtMarken(werte: UebersichtWerte, orte: readonly OrtsOption[]): FilterMarke[] {
  const kategorien = Object.entries(KATEGORIE_BEZEICHNUNG).map(([wert, text]) => ({ wert, text }));
  return filterMarken(DOKUMENTE_PFAD, { ...werte }, [
    werte.q !== "" && { name: "q", text: `Suche: ${werte.q}` },
    werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
    werte.kategorie !== "" && { name: "kategorie", text: filterText("Art", kategorien, werte.kategorie) },
    werte.jahr !== "" && { name: "jahr", text: `Jahr: ${werte.jahr}` },
    werte.mieter !== "" && { name: "mieter", text: "für Mieter freigegeben" },
    werte.ohnedatum !== "" && { name: "ohnedatum", text: "ohne Belegdatum" },
    werte.vorgang !== "" && { name: "vorgang", text: `${werte.vorgang} Vorgang` },
    werte.kandidaten !== "" && { name: "kandidaten", text: "auch Kaufkandidaten" },
  ]);
}

/** Gesetzte Filter ohne den Schalter „auch Kaufkandidaten“, der die Liste erweitert statt einengt. */
export function istEingegrenzt(w: UebersichtWerte): boolean {
  return [w.q, w.ort, w.kategorie, w.jahr, w.mieter, w.ohnedatum, w.vorgang].some(Boolean);
}
