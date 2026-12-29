import type { ReactNode } from "react";
import { angebotHref } from "@/components/interessenten/angebot-hinweis";
import { Datenliste } from "@/components/ui/datenliste";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { euroText } from "@/lib/geld";
import { aufgeteilt } from "@/lib/neuvermietung/angebot";
import type { ExposeAnsicht } from "@/server/dienste/expose";

const HERKUNFT: Record<ExposeAnsicht["angebot"]["quelle"], string> = {
  offen: "Aus dem Angebot der laufenden Neuvermietung.",
  letzte: "Es läuft keine Neuvermietung. Das Exposé nennt die Werte der letzten.",
  vorschlag: "Es läuft keine Neuvermietung. Das Exposé nennt diese Vorschläge aus früheren Angaben zur Einheit.",
};

/** Miete, Kaution und „frei ab“ im Exposé: nur zu sehen, geändert wird das Angebot der Neuvermietung. */
export function AngebotAnzeige({ angebot: a, wohnungId, beginnen }: { angebot: ExposeAnsicht["angebot"]; wohnungId: string; beginnen?: ReactNode }) {
  const euro = (c: number | null) => {
    if (c === null) return null;
    return a.quelle === "vorschlag" ? <span className="text-gedaempft">{euroText(c)} (Vorschlag)</span> : euroText(c);
  };
  return (
    <div className="flex flex-col gap-3" data-testid="expose-angebot">
      <Datenliste
        eintraege={[
          { titel: "Kaltmiete", wert: euro(a.kaltmieteCent) },
          { titel: "Nebenkosten", wert: aufgeteilt(a) ? `${euroText(a.nebenkostenCent ?? 0)}, davon Heizkosten ${euroText(a.heizkostenCent)}` : euro(a.nebenkostenCent) },
          { titel: "Kaution", wert: euro(a.kautionCent) },
          { titel: "Frei ab", wert: a.freiAb ? formatiereDatum(a.freiAb) : "nach Vereinbarung" },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rand pb-4 text-sm">
        <p className="lesebreite text-gedaempft">
          {HERKUNFT[a.quelle]}{" "}
          {a.quelle === "offen" && a.neuvermietungId ? (
            <Verweis imText href={angebotHref(a.neuvermietungId)}>Angebot ändern</Verweis>
          ) : (
            !beginnen && <Verweis imText href={einheitReiterHref(wohnungId, "vermietung")}>Zur Neuvermietung</Verweis>
          )}
        </p>
        {beginnen}
      </div>
    </div>
  );
}
