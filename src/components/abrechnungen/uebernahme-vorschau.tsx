import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import type { Feldaenderung, KopfFeld, UebernahmeArt, UebernahmePlan } from "@/server/ki/uebernahme";
import { ergebnisText } from "./felder";

const FELD: Record<KopfFeld, string> = {
  zeitraumVon: "Zeitraum von",
  zeitraumBis: "Zeitraum bis",
  gesamtCent: "Gesamtkosten",
  umlagefaehigCent: "Umlagefähig",
  nichtUmlagefaehigCent: "Nicht umlagefähig",
  vorauszahlungenCent: "Vorauszahlungen",
  ergebnisCent: "Ergebnis",
  messdienst: "Messdienst",
  co2KostenCent: "CO2-Kosten gesamt",
  co2AnteilVermieterProzent: "Anteil Vermieter CO2 (%)",
  co2AnteilVermieterCent: "Anteil Vermieter CO2 (€)",
  ruecklageZufuehrungCent: "Zuführung Erhaltungsrücklage",
  ruecklageEntnahmeCent: "Aus der Rücklage bezahlte Erhaltung",
};

const UEBERNAHME_TEXT: Record<UebernahmeArt, string> = {
  HAUSGELD: "Übernimmt Zeitraum, Summen, Angaben zur Erhaltungsrücklage und die Posten dieses Dokuments.",
  HEIZKOSTEN: "Übernimmt Messdienst, CO2-Kosten und die Posten dieses Dokuments.",
  NUR_POSTEN: "Übernimmt nur die Posten dieses Dokuments.",
};

function wertText(feld: KopfFeld, w: Feldaenderung["vorher"]): string {
  if (w === null) return "leer";
  if (w instanceof Date) return formatiereDatum(w);
  if (feld === "ergebnisCent") return ergebnisText(w as number);
  if (feld === "co2AnteilVermieterProzent") return `${String(w).replace(".", ",")} %`;
  if (typeof w === "number") return formatiereEuro(w);
  return String(w);
}

/** Genau das, was „Übernehmen“ ändert: Kopf-Felder (vorher → nachher), ersetzte und neue Posten. */
export function UebernahmeVorschau({ plan }: { plan: UebernahmePlan }) {
  const nichts = plan.bereitsUebernommen || (plan.aenderungen.length === 0 && plan.neu.length === 0);
  if (nichts) {
    return (
      <div className="space-y-1 text-sm">
        <p className="text-gedaempft">{UEBERNAHME_TEXT[plan.art]}</p>
        <p>Bereits übernommen – die Abrechnung entspricht diesem Vorschlag.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm">
      <p className="text-gedaempft">{UEBERNAHME_TEXT[plan.art]}</p>
      {plan.aenderungen.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-gedaempft">Felder ({plan.aenderungen.length})</p>
          <ul className="divide-y divide-rand rounded-lg border border-rand">
            {plan.aenderungen.map((a) => (
              <li key={a.feld} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-1.5">
                <span className="min-w-0">{FELD[a.feld]}</span>
                <span className="tabular-nums">
                  <span className="text-gedaempft line-through decoration-rand-stark">{wertText(a.feld, a.vorher)}</span>
                  <span className="px-1.5 text-gedaempft" aria-label="wird zu">
                    →
                  </span>
                  <span className="font-medium">{wertText(a.feld, a.nachher)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {plan.neu.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-gedaempft">
            Posten: {plan.neu.length} {plan.neu.length === 1 ? "kommt" : "kommen"} dazu
            {plan.entfernt.length > 0 && `, ${plan.entfernt.length} aus diesem Dokument ${plan.entfernt.length === 1 ? "wird" : "werden"} ersetzt`}
            ; andere Posten bleiben
          </p>
          <ul className="divide-y divide-rand rounded-lg border border-rand">
            {plan.entfernt.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 px-3 py-1.5 text-gedaempft">
                <span className="min-w-0 break-words line-through">{p.bezeichnung}</span>
                <span className="shrink-0 tabular-nums line-through">{formatiereEuro(p.betragCent)}</span>
              </li>
            ))}
            {plan.neu.map((p, i) => (
              <li key={i} className="flex justify-between gap-3 px-3 py-1.5">
                <span className="min-w-0 break-words">
                  <span className="mr-1.5 text-erfolg" aria-label="neu">
                    +
                  </span>
                  {p.bezeichnung}
                  {p.umlagefaehig && <span className="ml-1.5 text-xs text-gedaempft">umlagefähig</span>}
                </span>
                <span className="shrink-0 tabular-nums">{formatiereEuro(p.betragCent)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {plan.co2Fehler && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {plan.co2Fehler} So lässt sich der Vorschlag nicht übernehmen; bitte die Werte von Hand erfassen.
        </p>
      )}
    </div>
  );
}
