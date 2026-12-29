// Thema „Steuer im Überblick“ (Paket „auswertungen“). Reine Funktion über den fertigen Steuer-Reports der Jahre: Es wird nichts neu
// gerechnet, nur nebeneinandergestellt. Keine Aussage zur Steuerlast.

import type { SteuerReport } from "@/lib/steuer-report";
import type { SteuerDaten } from "./typen";

export function steuerUebersicht(reports: readonly (SteuerReport & { ohneEigentuemer?: string[] })[]): SteuerDaten {
  const bereiche = new Map<string, SteuerDaten["bereiche"][number]>();
  for (const r of reports) for (const b of [...r.wohnungen, ...r.objekte]) if (!bereiche.has(b.id)) bereiche.set(b.id, { art: b.art, id: b.id, titel: b.titel, jahre: [] });
  for (const [id, zeile] of bereiche) {
    zeile.jahre = reports.map((r) => {
      const g = [...r.wohnungen, ...r.objekte].find((b) => b.id === id)?.gliederung;
      return { jahr: r.jahr, einnahmenCent: g?.einnahmenCent ?? 0, werbungskostenCent: g?.werbungskostenCent ?? 0, ergebnisCent: g?.ueberschussCent ?? 0 };
    });
  }
  return {
    jahre: reports.map((r) => {
      const g = r.gesamt.gliederung;
      const rubrik = (...namen: string[]) => g.rubriken.filter((x) => namen.includes(x.rubrik)).reduce((s, x) => s + x.cent, 0);
      const p35 = r.selbstgenutzt.flatMap((s) => s.summen);
      const summe35 = (k: string) => p35.filter((s) => s.steuerermaessigung === k).reduce((s, x) => s + x.betragCent, 0);
      return {
        jahr: r.jahr,
        einnahmenCent: g.einnahmenCent,
        werbungskostenCent: g.werbungskostenCent,
        ergebnisCent: g.ueberschussCent,
        abschreibungCent: rubrik("AFA", "AFA_BEWEGLICH"),
        schuldzinsenCent: rubrik("SCHULDZINSEN"),
        rubriken: g.rubriken.map((x) => ({ rubrik: x.rubrik, cent: x.cent })),
        paragraf35a: {
          dienstleistungenCent: summe35("HAUSHALTSNAHE_DIENSTLEISTUNG"),
          handwerkerCent: summe35("HANDWERKERLEISTUNG"),
          lohnanteilCent: p35.reduce((s, x) => s + x.lohnanteilCent, 0),
        },
        zuPruefen: r.pruefen.length,
      };
    }),
    bereiche: [...bereiche.values()].sort((a, b) => (a.art === b.art ? a.titel.localeCompare(b.titel, "de", { numeric: true }) : a.art === "wohnung" ? -1 : 1)),
    ohneEigentuemer: [...new Set(reports.flatMap((r) => r.ohneEigentuemer ?? []))],
  };
}
