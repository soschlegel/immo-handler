// „Als versendet markieren“ an einer Nebenkostenabrechnung: im geführten Weg und – nach einem Versand per E-Mail (Paket „pdfversand“) – als Angebot
// auf der Seite der Abrechnung. Den Status setzt immer ein Mensch.

import { setzeStatusAktion } from "@/app/(app)/abrechnungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { formatiereDatum, heute } from "@/lib/datum";

export function VersendetDialog({ versteckt, ergebnisFaelligAm, gesendetAm }: { versteckt: Record<string, string>; ergebnisFaelligAm: Date | null; /** Zeitpunkt der E-Mail, fertig formatiert */ gesendetAm?: string }) {
  return (
    <FormularDialog
      knopf="Als versendet markieren"
      titel="Abrechnung versendet?"
      beschreibung={`${gesendetAm ? `Das Schreiben ging am ${gesendetAm} per E-Mail hinaus. Als Tag des Versands trägt die App heute ein; ändern lässt er sich danach unter „Versand und Fälligkeit“. ` : ""}Ab dem Versand steht das Ergebnis im Mietkonto (Nachzahlung als Forderung, Guthaben als Gutschrift) und die Abrechnung bleibt unverändert. ${ergebnisFaelligAm ? `Fällig laut Schreiben am ${formatiereDatum(ergebnisFaelligAm)}${ergebnisFaelligAm.getTime() < heute().getTime() ? " (schon vergangen – bitte prüfen, ob das Schreiben ein neues Zahlungsziel braucht)" : ""}.` : "Ohne erzeugtes Schreiben fällig 30 Tage nach dem Versand."}`}
      aktion={setzeStatusAktion}
      felder={[]}
      versteckt={{ ...versteckt, status: "VERSENDET" }}
      absenden="Versendet"
    />
  );
}
