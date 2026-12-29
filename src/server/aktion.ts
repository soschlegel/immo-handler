// Gemeinsamer Ablauf der Server Actions: Akteur laden, Dienst aufrufen, Fehler in ein Ergebnis für das
// Formular umsetzen, nach Erfolg die Seiten neu laden. Rechte prüfen die Dienste selbst.

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { verlangeAkteur } from "@/server/access/akteur";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, ZugriffsFehler } from "@/server/access/fehler";
import { verlangeEigeneAnmeldung } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";

export type Ausgang<T> = { ok: true; wert: T } | { ok: false; ergebnis: AktionsErgebnis };

/** Meldung im Formular, wenn jemand anderes inzwischen gespeichert hat. */
export const KONFLIKT_MELDUNG = "Wurde inzwischen geändert – bitte prüfen und erneut speichern.";

/**
 * `laden` bestimmt, wer die Aktion aufrufen darf: Standard ist der Verwaltungsbereich (Mieter → 403);
 * Konto und Mieter-Bereich übergeben `verlangeSitzungsAkteur`.
 */
export async function fuehreAus<T>(
  dienst: (akteur: Akteur) => Promise<T>,
  laden: () => Promise<Akteur> = verlangeAkteur,
): Promise<Ausgang<T>> {
  try {
    const akteur = await laden();
    verlangeEigeneAnmeldung(akteur);
    const wert = await dienst(akteur);
    revalidatePath("/", "layout");
    return { ok: true, wert };
  } catch (fehler) {
    if (fehler instanceof EingabeFehler) {
      const { baseVersion, ...feldFehler } = fehler.feldFehler;
      return { ok: false, ergebnis: { status: "fehler", meldung: baseVersion ?? fehler.message, feldFehler } };
    }
    if (fehler instanceof KonfliktFehler) {
      // Seite neu laden: Offene Formulare bekommen so die neue Version (verstecktes Feld `baseVersion`), die Eingaben
      // bleiben stehen. Der zweite Versuch speichert erst nach diesem Hinweis.
      revalidatePath("/", "layout");
      return { ok: false, ergebnis: { status: "fehler", meldung: KONFLIKT_MELDUNG, konflikt: true } };
    }
    if (fehler instanceof ZugriffsFehler) {
      return { ok: false, ergebnis: { status: "fehler", meldung: fehler.message } };
    }
    console.error(fehler);
    return { ok: false, ergebnis: { status: "fehler", meldung: "Das hat nicht geklappt. Bitte erneut versuchen." } };
  }
}

/** Ergebnis einer Aktion ohne Weiterleitung. */
export function ergebnis<T>(ausgang: Ausgang<T>): AktionsErgebnis {
  return ausgang.ok ? { status: "ok", zeitpunkt: Date.now() } : ausgang.ergebnis;
}

/** Ergebnis mit einem Hinweis statt der üblichen Rückmeldung, wenn `hinweis` einen liefert (Paket „beleg“). */
export function ergebnisMitHinweis<T>(ausgang: Ausgang<T>, hinweis: (wert: T) => string | undefined): AktionsErgebnis {
  if (!ausgang.ok) return ausgang.ergebnis;
  const h = hinweis(ausgang.wert);
  return { status: "ok", zeitpunkt: Date.now(), ...(h ? { hinweis: h } : {}) };
}

/** Für Seiten: unbekannte Ids führen zur 404-Seite. */
export async function oder404<T>(laden: Promise<T>): Promise<T> {
  try {
    return await laden;
  } catch (fehler) {
    if (fehler instanceof NichtGefundenFehler) notFound();
    throw fehler;
  }
}

/** Text aus FormData (leer, wenn nicht vorhanden). */
export function text(daten: FormData, name: string): string {
  const wert = daten.get(name);
  return typeof wert === "string" ? wert : "";
}
