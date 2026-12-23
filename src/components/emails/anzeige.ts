// Anzeige-Helfer für E-Mails (ohne Abhängigkeit zum Server).

import { abrechnungTitel } from "@/components/abrechnungen/felder";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";

export const ZEITPUNKT = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** „Name“ aus „Name <adresse>“, sonst die Angabe selbst. */
export function absenderAnzeige(von: string): string {
  const m = /^\s*"?([^"<]*?)"?\s*<[^>]*>\s*$/.exec(von);
  return (m && m[1].trim()) || von.replace(/^<|>$/g, "") || "(unbekannt)";
}

interface OrtAngaben {
  wohnobjekt: { id: string; name: string } | null;
  wohnung: { id: string; bezeichnung: string; wohnobjekt: { name: string } } | null;
  mietverhaeltnis: { id: string; wohnung: { bezeichnung: string }; mieter: { name: string }[] } | null;
  abrechnung: { id: string; art: string; jahr: number; wohnung: { bezeichnung: string } } | null;
  hausverwaltung: { id: string; name: string } | null;
}

/** Ort einer E-Mail als Text und Link; null = nicht zugeordnet. */
export function emailOrt(e: OrtAngaben): { text: string; href: string; schluessel: string } | null {
  if (e.wohnobjekt) return { text: e.wohnobjekt.name, href: `/wohnobjekte/${e.wohnobjekt.id}`, schluessel: `wohnobjekt:${e.wohnobjekt.id}` };
  if (e.wohnung) {
    return {
      text: `${e.wohnung.wohnobjekt.name} · ${e.wohnung.bezeichnung}`,
      href: einheitAbschnittHref(e.wohnung.id, "emails"),
      schluessel: `wohnung:${e.wohnung.id}`,
    };
  }
  if (e.mietverhaeltnis) {
    const namen = e.mietverhaeltnis.mieter.map((m) => m.name).join(", ") || "Mietverhältnis";
    return {
      text: `${e.mietverhaeltnis.wohnung.bezeichnung} · ${namen}`,
      href: `/mietverhaeltnisse/${e.mietverhaeltnis.id}`,
      schluessel: `mietverhaeltnis:${e.mietverhaeltnis.id}`,
    };
  }
  if (e.abrechnung) {
    return {
      text: `${abrechnungTitel(e.abrechnung)} · ${e.abrechnung.wohnung.bezeichnung}`,
      href: `/abrechnungen/${e.abrechnung.id}`,
      schluessel: `abrechnung:${e.abrechnung.id}`,
    };
  }
  return null;
}

/**
 * Zuordnung für Listen: Ort, sonst die erkannte Hausverwaltung („Hausverwaltung · Name“, gedämpft anzeigen),
 * sonst null („nicht zugeordnet“).
 */
export function emailZuordnung(e: OrtAngaben): { text: string; href: string; nurHausverwaltung: boolean } | null {
  const ort = emailOrt(e);
  if (ort) return { text: ort.text, href: ort.href, nurHausverwaltung: false };
  if (e.hausverwaltung) {
    return { text: `Hausverwaltung · ${e.hausverwaltung.name}`, href: `/hausverwaltungen/${e.hausverwaltung.id}`, nurHausverwaltung: true };
  }
  return null;
}
