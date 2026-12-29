import { Fragment, type ReactNode } from "react";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import type { Herkunft } from "@/server/dienste/mietverhaeltnis-herkunft";

/** „Neuvermietung vom … · Interessent · Vertragsbedingungen“ am Mietverhältnis und am Mietvertrag; nur Ziele, die die Person öffnen darf. */
export function HerkunftVerweise({ h, ohneBedingungen = false }: { h: Herkunft; /** stehen auf der Seite schon an anderer Stelle */ ohneBedingungen?: boolean }) {
  const teile: [string, ReactNode][] = [
    ...(h.neuvermietung ? [[`/neuvermietungen/${h.neuvermietung.id}`, `Neuvermietung vom ${formatiereDatum(h.neuvermietung.begonnenAm)}`] as [string, ReactNode]] : []),
    ...(h.interessentId ? [[`/interessenten/${h.interessentId}`, "Interessent"] as [string, ReactNode]] : []),
    ...(h.bedingungenHref && !ohneBedingungen ? [[h.bedingungenHref, "Vertragsbedingungen"] as [string, ReactNode]] : []),
  ];
  return teile.map(([href, text], i) => (
    <Fragment key={href}>
      {i > 0 && " · "}
      <Verweis imText href={href}>
        {text}
      </Verweis>
    </Fragment>
  ));
}
