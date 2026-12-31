// Angaben eines Eintrags für die Tabelle des Adressbuchs im Browser (`AdressbuchKarten`): nur, was die Zeile zeigt. Ids und die Adressen der
// Orte bleiben auf dem Server; Leeres fehlt ganz, damit die Seite klein bleibt.

import type { AdressArt } from "@/lib/kontakte/adressbuch";
import { gewerkeText } from "@/lib/kontakte/gewerk";
import type { AdressbuchSeite } from "@/server/dienste/adressbuch";

type Eintrag = AdressbuchSeite["eintraege"][number];

export interface TabellenAdresse {
  schluessel: string;
  href: string;
  anzeige: string;
  art: AdressArt;
  stand?: NonNullable<Eintrag["stand"]>;
  bevorzugt?: true;
  /** Zeile unter dem Namen: Firma, Bezeichnung, Gewerke */
  unter?: string;
  telefon?: string;
  mobil?: string;
  email?: string;
  allgemein?: true;
  /** höchstens `MAX_ORTE` */
  orte?: string[];
  weitereOrte?: number;
}

/** Höchstens so viele Orte je Zeile; der Rest steht am Ursprung. */
export const MAX_ORTE = 3;

export function tabellenAdresse(e: Eintrag): TabellenAdresse {
  const unter = [e.name ? e.firma : null, e.bezeichnung, gewerkeText(e.gewerke)].filter(Boolean).join(" · ");
  return {
    schluessel: e.schluessel,
    href: e.href,
    anzeige: e.anzeige,
    art: e.art,
    ...(e.stand && { stand: e.stand }),
    ...(e.bevorzugt && { bevorzugt: true as const }),
    ...(unter && { unter }),
    ...(e.telefon && { telefon: e.telefon }),
    ...(e.mobil && { mobil: e.mobil }),
    ...(e.email && { email: e.email }),
    ...(e.allgemein && { allgemein: true as const }),
    ...(e.orte.length > 0 && { orte: e.orte.slice(0, MAX_ORTE).map((o) => o.text) }),
    ...(e.orte.length > MAX_ORTE && { weitereOrte: e.orte.length - MAX_ORTE }),
  };
}
