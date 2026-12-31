import type { OrtsOption } from "@/lib/orts-optionen";
import type { UebersichtZeile } from "@/server/dienste/dokument-uebersicht";
import { UebersichtTabelle } from "./uebersicht-tabelle";
import { tabellenDokument } from "./uebersicht-zeile";

/** Liste „Alle Dokumente“: gibt der Tabelle im Browser je Dokument nur ihre Angaben, die Orte einmal für alle und nur, wenn jemand umhängen darf. */
export function UebersichtListe({ dokumente, orte }: { dokumente: UebersichtZeile[]; /** Ziele zum Umhängen */ orte: OrtsOption[] }) {
  return <UebersichtTabelle dokumente={dokumente.map(tabellenDokument)} orte={dokumente.some((d) => d.bearbeitbar) ? orte : []} />;
}
