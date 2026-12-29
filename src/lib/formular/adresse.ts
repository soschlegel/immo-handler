// Adressen der Formulare (Paket „detailfeld“): Das offene Detailfeld steht als Suchparameter `formular` neben den
// Filtern der Seite, Formularseiten merken sich die Herkunft in `von`. Reine Funktionen.

export const FORMULAR_PARAM = "formular";
export const VON_PARAM = "von";

/** Name eines Formulars in der Adresse: „buchung-neu“ bzw. „buchung:<id>“. */
export function formularName(art: string, id?: string | null): string {
  return id ? `${art}:${id}` : `${art}-neu`;
}

/** Suchteil der Adresse mit offenem Formular; alle anderen Parameter (Filter, Blättern, Reiter) bleiben. */
export function mitFormular(suche: string, name: string): string {
  const p = new URLSearchParams(suche);
  p.set(FORMULAR_PARAM, name);
  return `?${p.toString().replaceAll("%3A", ":")}`;
}

/** Suchteil ohne Formular; leer, wenn nichts übrig bleibt. */
export function ohneFormular(suche: string): string {
  const p = new URLSearchParams(suche);
  if (!p.has(FORMULAR_PARAM)) return suche && !suche.startsWith("?") ? `?${suche}` : suche;
  p.delete(FORMULAR_PARAM);
  const rest = p.toString();
  return rest ? `?${rest}` : "";
}

const BASIS = "http://intern.invalid";

/** Nur Adressen innerhalb der App (Pfad mit Suche und Anker); alles andere null (keine offene Weiterleitung). */
export function interneAdresse(wert: string | string[] | null | undefined): string | null {
  const w = Array.isArray(wert) ? wert[0] : wert;
  if (!w || !w.startsWith("/") || w.startsWith("//") || /[\\\u0000-\u001f]/.test(w)) return null;
  try {
    const u = new URL(w, BASIS);
    if (u.origin !== BASIS || u.pathname.startsWith("//") || u.pathname.startsWith("/api/")) return null;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return null;
  }
}

/** Ziel nach Speichern oder Abbrechen: die Herkunft, sonst die Vorgabe der Seite. */
export function ruecksprung(von: string | string[] | null | undefined, vorgabe: string): string {
  return interneAdresse(von) ?? vorgabe;
}

/** Adresse einer Formularseite mit Parametern und Herkunft. */
export function formularSeite(pfad: string, parameter: Record<string, string | null | undefined> = {}, von?: string): string {
  const p = new URLSearchParams();
  for (const [name, wert] of Object.entries(parameter)) if (wert) p.set(name, wert);
  if (von) p.set(VON_PARAM, von);
  const s = p.toString();
  return s ? `${pfad}?${s}` : pfad;
}

/** Anker des Abschnitts „Schlüssel“ auf der Formularseite der Einheit */
export const SCHLUESSEL_ANKER = "schluessel";
/** Anker eines Felds auf einer Formularseite („feld-wohnflaecheQm“) */
export const feldAnker = (name: string): string => `feld-${name}`;

/** Bleibt man beim Wechsel auf derselben Seite mit derselben Suche (nur ein Anker)? Dann geht nichts verloren. */
export function nurAnker(jetzt: string, ziel: string): boolean {
  const a = new URL(jetzt, BASIS);
  const b = new URL(ziel, BASIS);
  return a.origin === b.origin && a.pathname === b.pathname && a.search === b.search;
}
