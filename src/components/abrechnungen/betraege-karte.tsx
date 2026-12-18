import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { co2AnteilVorschlag, summenAusPosten, type PostenBetrag } from "@/lib/abrechnung";
import { formatiereEuro } from "@/lib/geld";
import { ErgebnisRechnung } from "./ergebnis-rechnung";
import { ergebnisText, prozentZuEingabe } from "./felder";

export interface BetraegeAbrechnung {
  art: "HAUSGELD" | "NEBENKOSTEN";
  gesamtCent: number | null;
  umlagefaehigCent: number | null;
  nichtUmlagefaehigCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
  messdienst: string | null;
  co2KostenCent: number | null;
  co2AnteilVermieterProzent: { toString(): string } | null;
  co2AnteilVermieterCent: number | null;
  posten: PostenBetrag[];
}

export function hatCo2(a: Pick<BetraegeAbrechnung, "messdienst" | "co2KostenCent" | "co2AnteilVermieterProzent" | "co2AnteilVermieterCent">) {
  return a.messdienst !== null || a.co2KostenCent !== null || a.co2AnteilVermieterProzent !== null || a.co2AnteilVermieterCent !== null;
}

/** Beträge der Abrechnung mit Block „CO2-Kosten“ (nur wenn gefüllt) und bei NEBENKOSTEN der Rechnung zum Ergebnis. */
export function BetraegeKarte({
  a,
  grundlageCo2,
  schreiben,
}: {
  a: BetraegeAbrechnung;
  /** CO2-Werte der zugrunde liegenden Hausgeld-Abrechnung, wenn diese welche hat und die eigene keine. */
  grundlageCo2?: { titel: string; co2KostenCent: number | null; co2AnteilVermieterCent: number | null } | null;
  schreiben: boolean;
}) {
  const summen = summenAusPosten(a.posten);
  const prozent = a.co2AnteilVermieterProzent?.toString() ?? null;
  const vorschlag = co2AnteilVorschlag(a.co2KostenCent, prozent);
  return (
    <Karte className="self-start">
      <KarteKopf titel="Beträge" />
      <KarteInhalt className="space-y-5">
        <Datenliste
          eintraege={[
            { titel: "Gesamtkosten", wert: formatiereEuro(a.gesamtCent) },
            { titel: "Vorauszahlungen", wert: formatiereEuro(a.vorauszahlungenCent) },
            { titel: "Umlagefähig", wert: formatiereEuro(a.umlagefaehigCent) },
            { titel: "Nicht umlagefähig", wert: formatiereEuro(a.nichtUmlagefaehigCent) },
            {
              titel: "Ergebnis",
              wert: a.ergebnisCent !== null && (
                <span className={a.ergebnisCent < 0 ? "font-semibold text-erfolg" : "font-semibold"}>{ergebnisText(a.ergebnisCent)}</span>
              ),
              breit: true,
            },
          ]}
        />
        {a.posten.length > 0 && a.gesamtCent !== null && a.gesamtCent !== summen.gesamtCent && (
          <p className="text-xs text-warnung">Die Gesamtkosten weichen von der Summe der Posten ({formatiereEuro(summen.gesamtCent)}) ab.</p>
        )}

        {hatCo2(a) && (
          <section aria-labelledby="co2-titel" className="border-t border-rand pt-4">
            <h3 id="co2-titel" className="mb-3 text-sm font-semibold">
              CO2-Kosten
            </h3>
            <Datenliste
              eintraege={[
                { titel: "CO2-Kosten gesamt", wert: formatiereEuro(a.co2KostenCent) },
                { titel: "Messdienst", wert: a.messdienst },
                { titel: "Anteil Eigentümer", wert: prozent !== null ? `${prozentZuEingabe(a.co2AnteilVermieterProzent)} %` : "" },
                {
                  titel: "Anteil Eigentümer (€)",
                  wert: a.co2AnteilVermieterCent !== null && (
                    <span>
                      {formatiereEuro(a.co2AnteilVermieterCent)}
                      {vorschlag !== null && vorschlag !== a.co2AnteilVermieterCent && (
                        <span className="block text-xs text-gedaempft">eingegeben; rechnerisch {formatiereEuro(vorschlag)}</span>
                      )}
                    </span>
                  ),
                },
              ]}
            />
            {a.art === "HAUSGELD" && (
              <p className="mt-3 text-xs text-gedaempft">Bei Hausgeld nur Angabe; das Ergebnis ändert sich dadurch nicht.</p>
            )}
          </section>
        )}
        {!hatCo2(a) && grundlageCo2 && (
          <p className="rounded-lg border border-rand p-3 text-xs text-gedaempft">
            {grundlageCo2.titel} enthält CO2-Kosten ({formatiereEuro(grundlageCo2.co2KostenCent) || "–"}, Anteil Eigentümer{" "}
            {formatiereEuro(grundlageCo2.co2AnteilVermieterCent) || "–"}).
            {schreiben && " Über „Bearbeiten“ lassen sie sich übernehmen."}
          </p>
        )}

        {a.art === "NEBENKOSTEN" && (
          <ErgebnisRechnung
            umlagefaehigCent={a.umlagefaehigCent}
            co2AnteilVermieterCent={a.co2AnteilVermieterCent}
            vorauszahlungenCent={a.vorauszahlungenCent}
            ergebnisCent={a.ergebnisCent}
            vermieter="Eigentümer"
          />
        )}
      </KarteInhalt>
    </Karte>
  );
}
