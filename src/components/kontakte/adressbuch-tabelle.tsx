import type { AdressbuchSeite } from "@/server/dienste/adressbuch";
import { AdressbuchKarten } from "./adressbuch-karten";
import { tabellenAdresse } from "./adressbuch-zeile";

/** Eine Zeile je Person oder Firma; die Tabelle im Browser bekommt je Eintrag nur, was sie zeigt. */
export function AdressbuchTabelle({ eintraege }: { eintraege: AdressbuchSeite["eintraege"] }) {
  return <AdressbuchKarten eintraege={eintraege.map(tabellenAdresse)} />;
}
