// „Bitte prüfen“ oben im Steuer-Report (Paket „steuer“): Hinweise mit Fundstelle; je nach Art ein Feld für die
// geplante Zuführung laut Wirtschaftsplan oder „Rest in diesem Jahr ansetzen“ (Entscheidung beim Anwender).
// Server-Komponente; die Dialoge sind Client-Komponenten mit Server Actions.

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { setzeRuecklagenplanAktion, setzeVerteilungsRestAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { centZuEingabe, euroText } from "@/lib/geld";
import type { PruefPunkt } from "@/lib/steuer/pruefen";

function ortHref(p: PruefPunkt): string | null {
  if (p.wohnungId) return `/wohnungen/${p.wohnungId}?reiter=finanzen`;
  if (p.wohnobjektId) return `/wohnobjekte/${p.wohnobjektId}`;
  return null;
}

export function BittePruefen({ punkte, jahr, schreiben }: { punkte: PruefPunkt[]; jahr: number; schreiben: boolean }) {
  if (punkte.length === 0) return null;
  return (
    <section aria-labelledby="report-pruefen" className="rounded-xl border border-warnung/40 bg-warnung-weich/60 p-4" data-testid="bitte-pruefen">
      <h2 id="report-pruefen" className="mb-2 flex items-center gap-2 text-base font-semibold tracking-tight text-warnung">
        <TriangleAlert className="size-4" aria-hidden />
        Bitte prüfen ({punkte.length})
      </h2>
      <ul className="flex flex-col gap-3 text-sm">
        {punkte.map((p, i) => {
          const href = ortHref(p);
          return (
            <li key={`${p.art}-${p.wohnungId ?? p.wohnobjektId}-${p.rest?.buchungId ?? i}`} className="flex flex-col gap-1.5" data-art={p.art}>
              <p>
                {href ? (
                  <Link href={href} className="font-medium underline-offset-4 hover:underline">
                    {p.titel}
                  </Link>
                ) : (
                  <span className="font-medium">{p.titel}</span>
                )}
                : {p.text}
                {p.fundstelle && <span className="text-gedaempft"> ({p.fundstelle})</span>}
              </p>
              {schreiben && p.wohnungId && (p.art === "ruecklageUnbekannt" || p.art === "ruecklageVorlaeufig") && (
                <div className="flex flex-wrap gap-2">
                  <FormularDialog
                    knopf={p.art === "ruecklageUnbekannt" ? "Zuführung laut Wirtschaftsplan eintragen" : "Wirtschaftsplan ändern"}
                    titel={`Geplante Zuführung zur Erhaltungsrücklage ${jahr}`}
                    beschreibung="Anteil der Einheit laut Wirtschaftsplan der Gemeinschaft. Der Report zieht ihn vorläufig vom Hausgeld ab, bis die Hausgeld-Abrechnung des Jahres eine Zuführung nennt. Leer lassen entfernt den Wert. Überschlag, keine Steuerberatung."
                    aktion={setzeRuecklagenplanAktion}
                    felder={[{ name: "betrag", beschriftung: "Zuführung im Jahr (€)", typ: "euro", platzhalter: "z. B. 780,00" }]}
                    versteckt={{ wohnungId: p.wohnungId, jahr: String(jahr), baseVersion: p.plan ? String(p.plan.version) : "" }}
                    werte={p.plan ? { betrag: centZuEingabe(p.plan.cent) } : {}}
                    absenden="Eintragen"
                  />
                </div>
              )}
              {schreiben && p.rest && (
                <div className="flex flex-wrap gap-2">
                  <FormularDialog
                    knopf="Rest in diesem Jahr ansetzen"
                    titel={`Rest von ${euroText(p.rest.offenCent)} in ${jahr} ansetzen?`}
                    beschreibung={`Der noch nicht abgezogene Teil der verteilten Instandhaltung zählt dann vollständig in ${jahr}, in späteren Jahren nichts mehr (§ 82b EStDV). Rücknehmen lässt es sich an der Buchung. Überschlag, keine Steuerberatung.`}
                    aktion={setzeVerteilungsRestAktion}
                    felder={[]}
                    versteckt={{ id: p.rest.buchungId, baseVersion: String(p.rest.version), jahr: String(jahr) }}
                    absenden="Ansetzen"
                    rueckmeldung="Angesetzt"
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
