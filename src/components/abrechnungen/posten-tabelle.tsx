import { Klapptext } from "@/components/ui/klapptext";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis } from "@/components/ui/verweis";
import { summenAusPosten } from "@/lib/abrechnung";
import { formatiereEuro } from "@/lib/geld";

export interface PostenZeile {
  id: string;
  bezeichnung: string;
  betragCent: number;
  umlagefaehig: boolean;
  schluessel: string | null;
  /** Herkunft: Dokument, aus dessen KI-Vorschlag der Posten stammt (nur in der Verwaltung). */
  dokument?: { id: string; titel: string } | null;
  /** Herkunft: Grundsteuer der Wohnung (nur in der Verwaltung). */
  grundsteuer?: { jahr: number } | null;
  /** § 35a EStG (Paket „Häuser“, nur in der Verwaltung) */
  steuerermaessigung?: string | null;
  lohnanteilCent?: number | null;
}

const STEUER_TEXT: Record<string, string> = {
  HAUSHALTSNAHE_DIENSTLEISTUNG: "§ 35a: haushaltsnahe Dienstleistung",
  HANDWERKERLEISTUNG: "§ 35a: Handwerkerleistung",
};

/** Posten einer Abrechnung mit Summen im Fuß. */
export function PostenTabelle({ posten, hinweise = {} }: { posten: PostenZeile[]; /** Paket „stichtage“: kurzer Hinweis je Posten-Id */ hinweise?: Record<string, string> }) {
  const summen = summenAusPosten(posten);
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Bezeichnung</KopfZelle>
          <KopfZelle className="hidden @lg:table-cell">Schlüssel</KopfZelle>
          <KopfZelle className="hidden @lg:table-cell">Umlagefähig</KopfZelle>
          <KopfZelle rechts>Betrag</KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {posten.map((p) => (
          <Zeile key={p.id}>
            <Zelle className="align-top">
              <Klapptext text={p.bezeichnung} />
              {p.dokument && (
                <Verweis href={`/dokumente/${p.dokument.id}`} className="block text-xs">aus {p.dokument.titel}</Verweis>
              )}
              {hinweise[p.id] && <span className="block text-xs text-warnung">{hinweise[p.id]}</span>}
              {p.grundsteuer && <span className="block text-xs text-gedaempft">aus Grundsteuer {p.grundsteuer.jahr}</span>}
              {p.steuerermaessigung && (
                <span className="block text-xs text-gedaempft">
                  {STEUER_TEXT[p.steuerermaessigung] ?? p.steuerermaessigung}
                  {p.lohnanteilCent !== null && p.lohnanteilCent !== undefined && ` · Lohnanteil ${formatiereEuro(p.lohnanteilCent)}`}
                </span>
              )}
              <span className="block text-xs text-gedaempft @lg:hidden">
                {[p.schluessel, p.umlagefaehig ? "umlagefähig" : "nicht umlagefähig"].filter(Boolean).join(" · ")}
              </span>
            </Zelle>
            <Zelle className="hidden text-gedaempft @lg:table-cell">{p.schluessel ?? "–"}</Zelle>
            <Zelle className="hidden @lg:table-cell">{p.umlagefaehig ? "ja" : "nein"}</Zelle>
            <Zelle rechts className="whitespace-nowrap">{formatiereEuro(p.betragCent)}</Zelle>
          </Zeile>
        ))}
      </TabellenRumpf>
      <tfoot className="border-t border-rand-stark bg-flaeche-2/60 text-sm">
        {(
          [
            ["Summe", summen.gesamtCent, true],
            ["davon umlagefähig", summen.umlagefaehigCent, false],
            ["davon nicht umlagefähig", summen.nichtUmlagefaehigCent, false],
          ] as const
        ).map(([titel, cent, fett]) => (
          <tr key={titel}>
            {/* schmal sind nur zwei Spalten sichtbar */}
            <td className={`px-4 py-2 @lg:hidden ${fett ? "font-semibold" : "text-gedaempft"}`}>{titel}</td>
            <td colSpan={3} className={`hidden px-4 py-2 @lg:table-cell ${fett ? "font-semibold" : "text-gedaempft"}`}>
              {titel}
            </td>
            <td className={`px-4 py-2 text-right tabular-nums ${fett ? "font-semibold" : ""}`}>{formatiereEuro(cent)}</td>
          </tr>
        ))}
      </tfoot>
    </Tabelle>
  );
}
