import Link from "next/link";
import { SortierKopf } from "@/components/ui/sortier-kopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { formatiereDatum } from "@/lib/datum";
import { einheitText } from "@/lib/nutzung";
import type { Sortierung } from "@/lib/listen";
import type { WohnungSpalte, WohnungsZeile } from "@/lib/wohnungs-liste";

export const qm = (wert: number) => `${wert.toLocaleString("de-DE", { maximumFractionDigits: 2 })} m²`;

const LINK = "relative z-10 underline-offset-4 hover:underline focus-visible:underline";

/**
 * Mieter der Einheit: laufendes Mietverhältnis, sonst „selbst genutzt seit …“ bzw. „nicht vermietet“ (dezent) und
 * ggf. „ab TT.MM.JJJJ …“.
 */
function MieterZelle({ w }: { w: WohnungsZeile }) {
  if (w.aktuell) {
    return (
      <Link href={`/mietverhaeltnisse/${w.aktuell.id}`} className={`${LINK} break-words`}>
        {w.aktuell.mieter.join(", ") || "ohne Namen"}
      </Link>
    );
  }
  return (
    <span className="text-gedaempft">
      <span className="italic">
        {w.nutzung === "selbst" ? `selbst genutzt${w.selbstSeit ? ` seit ${formatiereDatum(w.selbstSeit)}` : ""}` : "nicht vermietet"}
      </span>
      {w.naechstes && (
        <>
          {" · "}
          <Link href={`/mietverhaeltnisse/${w.naechstes.id}`} className={LINK}>
            ab {formatiereDatum(w.naechstes.beginn)}
            {w.naechstes.mieter.length > 0 && ` ${w.naechstes.mieter.join(", ")}`}
          </Link>
        </>
      )}
    </span>
  );
}

/**
 * Einheiten als Tabelle; die ganze Zeile führt zur Einheit (Link über die Zeile gespannt), der Mieter zum
 * Mietverhältnis. Auf schmalen Bildschirmen stehen Wohnobjekt, Lage und Mieter unter der Bezeichnung.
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
    <Tabelle>
      <TabellenKopf>
        <tr>
          {kopf("Wohnobjekt", "objekt", "hidden md:table-cell")}
          {kopf("Einheit", "bezeichnung")}
          <KopfZelle className="hidden lg:table-cell">Lage</KopfZelle>
          {kopf("Fläche", "flaeche", "px-2 sm:px-4", true)}
          {kopf("Mieter", "mieter", "hidden sm:table-cell")}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {wohnungen.map((w) => (
          <Zeile key={w.id} className="relative">
            <Zelle className="hidden align-top md:table-cell">
              <span className="break-words text-gedaempft">{w.wohnobjekt.name}</span>
            </Zelle>
            <Zelle className="align-top">
              <Link
                href={`/wohnungen/${w.id}`}
                className="font-medium break-words underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:underline"
              >
                {w.bezeichnung}
              </Link>
              {w.art !== "WOHNUNG" && <span className="ml-1.5 text-xs text-gedaempft">{einheitText(w.art)}</span>}
              <span className="block text-xs break-words text-gedaempft md:hidden">{w.wohnobjekt.name}</span>
              {w.lage && <span className="block text-xs break-words text-gedaempft lg:hidden">{w.lage}</span>}
              <span className="mt-1 block text-xs sm:hidden">
                <MieterZelle w={w} />
              </span>
            </Zelle>
            <Zelle className="hidden align-top break-words text-gedaempft lg:table-cell">{w.lage ?? "–"}</Zelle>
            <Zelle rechts className="px-2 align-top whitespace-nowrap sm:px-4">
              {w.wohnflaecheQm === null ? <span className="text-gedaempft">–</span> : qm(w.wohnflaecheQm)}
            </Zelle>
            <Zelle className="hidden align-top sm:table-cell">
              <MieterZelle w={w} />
            </Zelle>
          </Zeile>
        ))}
      </TabellenRumpf>
    </Tabelle>
  );
}
