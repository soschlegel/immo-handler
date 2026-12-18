import { ergebnisVorschlag } from "@/lib/abrechnung";
import { formatiereEuro } from "@/lib/geld";
import { ergebnisText } from "./felder";

/**
 * Nachvollziehbare Rechnung einer Nebenkostenabrechnung: umlagefähig − Anteil Vermieter an den CO2-Kosten −
 * Vorauszahlungen = Ergebnis. Für Verwaltung und Mieter gleich; nur wenn die Beträge dafür vorliegen.
 */
export function ErgebnisRechnung({
  umlagefaehigCent,
  co2AnteilVermieterCent,
  vorauszahlungenCent,
  ergebnisCent,
  vermieter = "Vermieter",
}: {
  umlagefaehigCent: number | null;
  co2AnteilVermieterCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
  /** Bezeichnung des Vermieters in der Zeile zum CO2-Anteil („Eigentümer“ in der Verwaltung). */
  vermieter?: string;
}) {
  if (umlagefaehigCent === null || vorauszahlungenCent === null) return null;
  const berechnet = ergebnisVorschlag("NEBENKOSTEN", { gesamtCent: null, umlagefaehigCent, vorauszahlungenCent, co2AnteilVermieterCent });
  const zeilen: [string, string, number][] = [
    ["", "Umlagefähige Kosten", umlagefaehigCent],
    ...(co2AnteilVermieterCent !== null && co2AnteilVermieterCent !== 0
      ? ([["−", `Anteil ${vermieter} an den CO2-Kosten`, co2AnteilVermieterCent]] as [string, string, number][])
      : []),
    ["−", "Vorauszahlungen", vorauszahlungenCent],
  ];
  return (
    <div className="rounded-lg border border-rand bg-flaeche-2/40 p-3 text-sm">
      <p className="mb-2 text-xs font-medium text-gedaempft">Rechnung</p>
      <table className="w-full tabular-nums">
        <tbody>
          {zeilen.map(([zeichen, titel, cent]) => (
            <tr key={titel}>
              <td className="w-4 pr-1 align-top text-gedaempft">{zeichen}</td>
              <td className="py-0.5 pr-3">{titel}</td>
              <td className="py-0.5 text-right whitespace-nowrap">{formatiereEuro(cent)}</td>
            </tr>
          ))}
          <tr className="border-t border-rand font-semibold">
            <td className="pr-1 text-gedaempft">=</td>
            <td className="pt-1 pr-3">{berechnet === null ? "Ergebnis" : ergebnisText(berechnet).split(" ")[0]}</td>
            <td className="pt-1 text-right whitespace-nowrap">{formatiereEuro(berechnet === null ? null : Math.abs(berechnet))}</td>
          </tr>
        </tbody>
      </table>
      {ergebnisCent !== null && berechnet !== null && ergebnisCent !== berechnet && (
        <p className="mt-2 text-xs text-warnung">Das gespeicherte Ergebnis ({ergebnisText(ergebnisCent)}) weicht von dieser Rechnung ab.</p>
      )}
    </div>
  );
}
