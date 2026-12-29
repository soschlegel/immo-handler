// Weg zurück zum Vorgang, aus dem eine E-Mail entstand (Paket „wegweiser“): Nach „Jetzt senden“ steht man unter „Gesendet“, gearbeitet hat man
// am Mietvertrag, an der Abrechnung, am Interessenten … Reine Funktion; wer die E-Mail sehen darf, darf auch ihren Bezug sehen (mail/recht.ts).

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { objektAbschnittHref } from "@/lib/objekt-reiter";

interface Bezug {
  abrechnung: { id: string; jahr: number } | null;
  mietverhaeltnis: { id: string } | null;
  schaden: { id: string } | null;
  interessent: { id: string } | null;
  email: { id: string } | null;
  wohnung: { id: string } | null;
  wohnobjekt: { id: string } | null;
  anhaenge: readonly { dokument: { kategorie: string } | null }[];
}

/** Text und Adresse für „Zurück zu …“; null bei einer Testnachricht oder wenn es den Bezug nicht mehr gibt. */
export function rueckweg(m: Bezug): { text: string; href: string } | null {
  if (m.abrechnung) return { text: `Zurück zur Abrechnung ${m.abrechnung.jahr}`, href: `/abrechnungen/${m.abrechnung.id}` };
  if (m.mietverhaeltnis) {
    if (m.anhaenge.some((a) => a.dokument?.kategorie === "MIETVERTRAG")) return { text: "Zurück zum Mietvertrag", href: mvAbschnittHref(m.mietverhaeltnis.id, "mietvertrag") };
    return { text: "Zurück zum Mietverhältnis", href: `/mietverhaeltnisse/${m.mietverhaeltnis.id}` };
  }
  if (m.schaden) return { text: "Zurück zum Schaden", href: `/schaeden/${m.schaden.id}` };
  if (m.interessent) return { text: "Zurück zum Interessenten", href: `/interessenten/${m.interessent.id}` };
  if (m.wohnung) return { text: "Zurück zur Einheit", href: einheitReiterHref(m.wohnung.id, "dokumente") };
  if (m.wohnobjekt) return { text: "Zurück zum Wohnobjekt", href: objektAbschnittHref(m.wohnobjekt.id, "dokumente") };
  return m.email && { text: "Zurück zur E-Mail", href: `/postfach/${m.email.id}` };
}
