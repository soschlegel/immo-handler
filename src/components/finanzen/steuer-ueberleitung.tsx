// Überleitung von der Jahresmappe zum Steuer-Report auf der Seite (Paket „kaution2“): dieselben Zeilen wie im PDF „Für den
// Steuerberater“ (`ueberleitung`, hier wird nichts gerechnet). Aufklappbar; am Handy je Schritt eine Karte mit beiden Beträgen.

import { ChevronRight } from "lucide-react";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { ueberleitungBetrag, ueberleitungSatz, type UeberleitungZeile } from "@/lib/steuer/ueberleitung";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";

export function SteuerUeberleitung({ zeilen }: { zeilen: UeberleitungZeile[] }) {
  return (
    <details id="report-ueberleitung" className="druck-offen group mt-6 scroll-mt-20 rounded-xl border border-rand bg-flaeche px-4" data-testid="ueberleitung" suppressHydrationWarning>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 py-2 text-base font-semibold tracking-tight [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-gedaempft transition-transform group-open:rotate-90" aria-hidden />
        Überleitung von der Jahresmappe
      </summary>
      <div className="flex flex-col gap-3 pb-4">
        <p className="lesebreite text-sm text-gedaempft">
          Die Jahresmappe listet jede Buchung mit vollem Betrag, der Steuer-Report setzt an, was steuerlich zählt. {ueberleitungSatz(zeilen)}
        </p>
        <Tabelle karten>
          <TabellenKopf>
            <tr>
              <KopfZelle>Schritt</KopfZelle>
              <KopfZelle rechts className={spalte("ueberleitung", "betraege")}>Einnahmen</KopfZelle>
              <KopfZelle rechts className={spalte("ueberleitung", "betraege")}>Ausgaben</KopfZelle>
            </tr>
          </TabellenKopf>
          <TabellenRumpf>
            {zeilen.map((z) => {
              const einnahmen = ueberleitungBetrag(z, z.einnahmenCent);
              const ausgaben = ueberleitungBetrag(z, z.ausgabenCent);
              return (
                <Zeile key={z.schluessel} className={cn(z.art === "summe" && "bg-flaeche-2/60 font-semibold")} data-schritt={z.schluessel}>
                  <Zelle>
                    {z.text}
                    {z.einzeln.map((t) => (
                      <span key={t} className="block text-xs font-normal text-gedaempft">
                        {t}
                      </span>
                    ))}
                    <span className={cn(stattSpalte("ueberleitung", "betraege"), "mt-1 grid grid-cols-2 gap-x-3 text-sm tabular-nums")}>
                      <span>
                        <span className="block text-xs font-normal text-gedaempft">Einnahmen</span>
                        {einnahmen || "–"}
                      </span>
                      <span>
                        <span className="block text-xs font-normal text-gedaempft">Ausgaben</span>
                        {ausgaben || "–"}
                      </span>
                    </span>
                  </Zelle>
                  <Zelle rechts className={cn(spalte("ueberleitung", "betraege"), "whitespace-nowrap tabular-nums")}>{einnahmen}</Zelle>
                  <Zelle rechts className={cn(spalte("ueberleitung", "betraege"), "whitespace-nowrap tabular-nums")}>{ausgaben}</Zelle>
                </Zeile>
              );
            })}
          </TabellenRumpf>
        </Tabelle>
      </div>
    </details>
  );
}
