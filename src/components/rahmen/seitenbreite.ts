// Breite je Seite an einer Stelle (Richtlinie „Breite Monitore“, Paket „breitbild“). Der Rahmen liest hier die Stufe der
// offenen Adresse; keine Seite setzt ihre Breite selbst. Maße und Rasterklassen stehen in src/app/globals.css.
//
// Neue Seite: hier eintragen, der Test `seitenbreite.test.ts` verlangt es. Übersicht, Liste, Tabelle oder Detailseite →
// `breit`; Fließtext, Formular, Einstellungen → `standard`; Karte, Baum oder Plan → `voll`.

/**
 * - `standard`: lesbare Breite für Fließtext, Formulare, Einstellungen
 * - `breit`: ganzes Fenster, der Rand wächst mit (Übersichten, Listen, Detailseiten)
 * - `voll`: ganzes Fenster, rechts nur der kleinste Rand (Karten, Bäume, Pläne)
 */
export type Seitenbreite = "standard" | "breit" | "voll";

/** Stufe je Seite; Schlüssel ist der Ordner unter `src/app/(app)`. */
export const SEITENBREITEN: Record<string, Seitenbreite> = {
  "/": "breit",
  "/abrechnungen": "breit",
  "/abrechnungen/[id]": "breit",
  "/abrechnungen/[id]/bearbeiten": "standard",
  "/abrechnungen/[id]/nebenkosten": "breit",
  "/abrechnungen/[id]/vorschlag/[dokumentId]": "standard",
  "/abrechnungen/neu": "standard",
  "/aufgaben": "breit",
  "/aufgaben/[id]": "breit",
  "/aufhebungsvertraege/[id]": "breit",
  "/auswertungen": "breit",
  "/belege": "breit",
  "/besichtigungen/[id]": "standard",
  "/dokumente": "breit",
  "/dokumente/[id]": "breit",
  "/eigentuemer": "breit",
  "/eigentuemer/[id]": "breit",
  "/eingang": "breit",
  "/einrichten": "breit",
  "/einstellungen": "standard",
  "/einstellungen/audit": "standard",
  "/einstellungen/automatik": "standard",
  "/einstellungen/erinnerungen": "standard",
  "/einstellungen/kaufrechner": "standard",
  "/einstellungen/mieter-adresse": "standard",
  "/einstellungen/schnittstellen": "standard",
  "/einstellungen/steuer": "standard",
  "/einstellungen/zugang": "standard",
  "/einstellungen/zugang/[id]": "standard",
  "/einstellungen/zugang/einladen": "standard",
  "/finanzen": "breit",
  "/hausverwaltungen": "breit",
  "/hausverwaltungen/[id]": "breit",
  "/hilfe": "standard",
  "/interessenten": "breit",
  "/interessenten/[id]": "breit",
  "/interessenten/[id]/bearbeiten": "standard",
  "/interessenten/[id]/uebernehmen": "standard",
  "/interessenten/alle": "breit",
  "/interessenten/links": "breit",
  "/interessenten/neu": "standard",
  "/kaufkandidaten": "breit",
  "/kaufkandidaten/neu": "standard",
  "/kaufkandidaten/vergleich": "breit",
  "/kontakte": "breit",
  "/kontakte/[id]": "breit",
  "/kontakte/[id]/zusammenfuehren": "standard",
  "/konto": "standard",
  "/kontoabgleich": "breit",
  "/kontoabgleich/import/[id]": "breit",
  "/kontoabgleich/umsatz/[id]/aufteilen": "standard",
  "/kontoabgleich/umsatz/[id]/verknuepfen": "standard",
  "/mieter": "breit",
  "/mietverhaeltnisse/[id]": "breit",
  "/mietverhaeltnisse/[id]/bearbeiten": "standard",
  "/mietverhaeltnisse/[id]/kaution-abrechnen": "standard",
  "/mietverhaeltnisse/[id]/mieterhoehung": "breit",
  "/mietverhaeltnisse/neu": "standard",
  "/mietvertraege/[id]": "standard",
  "/neuvermietungen/[id]": "breit",
  "/neuvermietungen/[id]/bedingungen": "standard",
  "/neuvermietungen/[id]/ermittlung": "standard",
  "/postfach": "breit",
  "/postfach/[id]": "standard",
  "/postfach/bereinigen": "breit",
  "/postfach/gesendet": "breit",
  "/postfach/gesendet/[id]": "breit",
  "/postfach/regeln": "standard",
  "/schaeden": "breit",
  "/schaeden/[id]": "breit",
  "/suche": "standard",
  "/uebergaben/[id]": "standard",
  "/vertraege": "breit",
  "/was-steht-an": "breit",
  "/wissen": "breit",
  "/wissen/[id]": "breit",
  "/wohnobjekte": "breit",
  "/wohnobjekte/[id]": "breit",
  "/wohnobjekte/[id]/bearbeiten": "standard",
  "/wohnobjekte/[id]/besichtigung": "standard",
  "/wohnobjekte/[id]/hauskosten": "breit",
  "/wohnobjekte/[id]/rechner": "breit",
  "/wohnobjekte/[id]/umlageschluessel": "standard",
  "/wohnobjekte/[id]/unterlagen": "breit",
  "/wohnobjekte/[id]/vorschlaege": "breit",
  "/wohnobjekte/[id]/vorschlaege/[vid]": "standard",
  "/wohnobjekte/[id]/zustand": "breit",
  "/wohnobjekte/neu": "standard",
  "/wohnungen": "breit",
  "/wohnungen/[id]": "breit",
  "/wohnungen/[id]/bearbeiten": "standard",
  "/wohnungen/[id]/expose": "standard",
  "/wohnungen/neu": "standard",
};

/**
 * Vorgabe für Adressen ohne Eintrag (praktisch nur „Seite nicht gefunden“ und Fehlerseiten, also kurzer Text). Bewusst
 * `standard`: Eine vergessene Seite ist dann zu schmal, aber lesbar; im Test fällt sie auf.
 */
export const STANDARD_SEITENBREITE: Seitenbreite = "standard";

const teile = (pfad: string) => pfad.split("/").filter(Boolean);
const MUSTER = Object.entries(SEITENBREITEN).map(([pfad, breite]) => ({ teile: teile(pfad), breite }));

/** Stufe einer Adresse. Feste Ordnernamen gehen vor Platzhaltern (`/postfach/regeln` vor `/postfach/[id]`). */
export function seitenbreite(pfad: string): Seitenbreite {
  const gesucht = teile(pfad);
  let bester: { breite: Seitenbreite; fest: number } | null = null;
  for (const m of MUSTER) {
    if (m.teile.length !== gesucht.length || !m.teile.every((t, i) => t.startsWith("[") || t === gesucht[i])) continue;
    const fest = m.teile.filter((t) => !t.startsWith("[")).length;
    if (!bester || fest > bester.fest) bester = { breite: m.breite, fest };
  }
  return bester?.breite ?? STANDARD_SEITENBREITE;
}

/** Klasse je Stufe (globals.css). Ausgeschrieben, damit die Suche nach dem Klassennamen beide Stellen findet. */
export const SEITEN_KLASSE: Record<Seitenbreite, string> = {
  standard: "seite seite-standard",
  breit: "seite seite-breit",
  voll: "seite seite-voll",
};
