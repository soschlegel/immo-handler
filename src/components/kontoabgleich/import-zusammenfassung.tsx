import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import type { holeKontoimport } from "@/server/dienste/kontoabgleich";

function zahl(n: number, eins: string, viele: string) {
  return `${n} ${n === 1 ? eins : viele}`;
}

/** Was beim Einlesen geschah: Zahlen, Fälle „möglicherweise schon gebucht“ und Hinweise zu versendeten Abrechnungen. Auf der Seite des Imports und über seiner Prüfliste. */
export function ImportZusammenfassung({ i }: { i: Awaited<ReturnType<typeof holeKontoimport>> }) {
  return (
    <>
      <p className="text-base font-medium" data-zusammenfassung>
        {zahl(i.zeilen, "Zeile", "Zeilen")}: {i.gebucht} gebucht, {i.bekannt} schon bekannt, {i.pruefung} zur Prüfung, {i.uebergangen} übergangen
        {i.fehlerhaft > 0 ? `, ${i.fehlerhaft} nicht lesbar` : ""}
      </p>
      {/* Paket „konto2“: Fälle, die nicht gebucht wurden, weil sie möglicherweise schon gebucht sind */}
      {i.befunde.monat + i.befunde.jahresbetrag + i.befunde.doppelzahlung > 0 && (
        <p className="mt-1 text-sm text-warnung" data-befunde>
          Davon nicht automatisch gebucht, weil möglicherweise schon gebucht:{" "}
          {[
            i.befunde.monat > 0 && `${i.befunde.monat} mit Buchung im selben Monat`,
            i.befunde.jahresbetrag > 0 && `${i.befunde.jahresbetrag} mit erfasstem Jahresbetrag`,
            i.befunde.doppelzahlung > 0 && `${i.befunde.doppelzahlung} mögliche Doppelzahlung${i.befunde.doppelzahlung === 1 ? "" : "en"}`,
          ]
            .filter(Boolean)
            .join(", ")}
          {"."}
        </p>
      )}
      {i.hinweise.length > 0 && (
        <Meldung ton="hinweis" className="mt-3">
          <ul className="flex flex-col gap-2" data-vorauszahlungs-hinweise>
            {i.hinweise.map((h) => (
              <li key={h.abrechnungId}>
                {h.text}{" "}
                <Verweis imText href={`/abrechnungen/${h.abrechnungId}`}>Zur Abrechnung {h.jahr}</Verweis>
              </li>
            ))}
          </ul>
        </Meldung>
      )}
    </>
  );
}
