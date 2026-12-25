import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { SortierKopf } from "@/components/ui/sortier-kopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenLink } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { einheitText, type Nutzung } from "@/lib/nutzung";
import type { Sortierung } from "@/lib/listen";
import type { WohnungSpalte, WohnungsZeile } from "@/lib/wohnungs-liste";

export const qm = (wert: number) => `${wert.toLocaleString("de-DE", { maximumFractionDigits: 2 })} m²`;

const NUTZUNG: Record<Nutzung, { text: string; ton: AbzeichenTon }> = {
  vermietet: { text: "vermietet", ton: "erfolg" },
  selbst: { text: "selbst genutzt", ton: "neutral" },
  leer: { text: "leer", ton: "warnung" },
};

/**
 * Mieter der Einheit: laufendes Mietverhältnis, sonst „selbst genutzt seit …“ bzw. „nicht vermietet“ (dezent) und
 * ggf. „ab TT.MM.JJJJ …“.
 */
function MieterZelle({ w }: { w: WohnungsZeile }) {
  if (w.aktuell) {
    return <span className="break-words">{w.aktuell.mieter.join(", ") || "ohne Namen"}</span>;
  }
  return (
    <span className="text-gedaempft">
      <span className="italic">
        {w.nutzung === "selbst" ? `selbst genutzt${w.selbstSeit ? ` seit ${formatiereDatum(w.selbstSeit)}` : ""}` : "nicht vermietet"}
      </span>
      {w.naechstes && (
        <>
          {` · ab ${formatiereDatum(w.naechstes.beginn)}`}
          {w.naechstes.mieter.length > 0 && ` ${w.naechstes.mieter.join(", ")}`}
        </>
      )}
    </span>
  );
}

/**
 * Einheiten als Tabelle; die ganze Zeile führt zur Einheit (`ZeilenLink`), das Mietverhältnis steht dort. In schmalen Tabellen stehen Wohnobjekt, Lage und Mieter unter der Bezeichnung, in breiten kommen Art
 * und Nutzung als eigene Spalten dazu.
 */
export function WohnungsTabelle({
  wohnungen,
  sortierung,
  sortHref,
}: {
  wohnungen: WohnungsZeile[];
  sortierung: Sortierung<WohnungSpalte>;
  sortHref: (spalte: WohnungSpalte) => string;
}) {
  const kopf = (titel: string, spalte: WohnungSpalte, className?: string, rechts?: boolean) => (
    <SortierKopf titel={titel} spalte={spalte} sortierung={sortierung} href={sortHref(spalte)} className={className} rechts={rechts} />
  );
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          {kopf("Wohnobjekt", "objekt", "hidden @2xl:table-cell")}
          {kopf("Einheit", "bezeichnung")}
          <KopfZelle className="hidden @6xl:table-cell">Art</KopfZelle>
          <KopfZelle className="hidden @3xl:table-cell">Lage</KopfZelle>
          {kopf("Fläche", "flaeche", "px-2 sm:px-4", true)}
          <KopfZelle className="hidden @6xl:table-cell">Nutzung</KopfZelle>
          {kopf("Mieter", "mieter", "hidden @lg:table-cell")}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {wohnungen.map((w) => (
          <Zeile key={w.id}>
            <Zelle className="hidden align-top @2xl:table-cell">
              <span className="break-words text-gedaempft">{w.wohnobjekt.name}</span>
            </Zelle>
            <Zelle className="align-top">
              <ZeilenLink href={`/wohnungen/${w.id}`}>{w.bezeichnung}</ZeilenLink>
              {w.art !== "WOHNUNG" && <span className="ml-1.5 text-xs text-gedaempft @6xl:hidden">{einheitText(w.art)}</span>}
              <span className="block text-xs break-words text-gedaempft @2xl:hidden">{w.wohnobjekt.name}</span>
              {w.lage && <span className="block text-xs break-words text-gedaempft @3xl:hidden">{w.lage}</span>}
              <span className="mt-1 block text-xs @lg:hidden">
                <MieterZelle w={w} />
              </span>
            </Zelle>
            <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">{einheitText(w.art)}</Zelle>
            <Zelle className="hidden align-top break-words text-gedaempft @3xl:table-cell">{w.lage ?? "–"}</Zelle>
            <Zelle rechts className="px-2 align-top whitespace-nowrap sm:px-4">
              {w.wohnflaecheQm === null ? <span className="text-gedaempft">–</span> : qm(w.wohnflaecheQm)}
            </Zelle>
            <Zelle className="hidden align-top @6xl:table-cell">
              <Abzeichen ton={NUTZUNG[w.nutzung].ton}>{NUTZUNG[w.nutzung].text}</Abzeichen>
            </Zelle>
            <Zelle className="hidden align-top @lg:table-cell">
              <MieterZelle w={w} />
            </Zelle>
          </Zeile>
        ))}
      </TabellenRumpf>
    </Tabelle>
  );
}
