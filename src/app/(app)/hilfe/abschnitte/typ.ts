import type { ReactNode } from "react";
import type { HilfeGruppe } from "@/lib/hilfe/gliederung";

/** Ein Abschnitt der Hilfe-Seite. */
export interface HilfeAbschnitt {
  /** Stabiler Anker, z. B. /hilfe#app-installieren (Kleinbuchstaben, Ziffern, Bindestrich; nicht umbenennen). */
  id: string;
  /** Gruppe in der Inhaltsübersicht (src/lib/hilfe/gliederung.ts). */
  gruppe: HilfeGruppe;
  titel: string;
  /** Eine Zeile: worum es geht (steht unter dem Titel, auch im zugeklappten Zustand). */
  kurz: string;
  /** Klassen des Inhalts. */
  klasse: string;
  inhalt: ReactNode;
}
