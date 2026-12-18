import type { ReactNode } from "react";

/** Ein Abschnitt der Hilfe-Seite: Überschrift, Klassen des Inhalts, Inhalt. */
export interface HilfeAbschnitt {
  titel: string;
  klasse: string;
  inhalt: ReactNode;
}
