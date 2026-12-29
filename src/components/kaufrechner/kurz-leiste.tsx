// Am Handy steht das Ergebnis weit unter den Eingaben (Paket „kauf2“): schmale, mitlaufende Kurzzusammenfassung am
// unteren Rand mit Monatsrate, Überschuss nach Steuern (bzw. Belastung bei Eigennutzung) und nötiger Miete; ein
// Tipp springt zum Ergebnis. Ab der breiten Ansicht (Ergebnis daneben) ausgeblendet.

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Ergebnis } from "@/lib/kaufrechner";
import { formatiereCent } from "@/lib/kaufrechner/format";

function Teil({ name, wert, ton }: { name: string; wert: string; ton?: "gut" | "schlecht" }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-[11px] text-gedaempft">{name}</span>
      <span className={cn("truncate text-sm font-semibold tabular-nums", ton === "gut" && "text-erfolg", ton === "schlecht" && "text-fehler")}>{wert}</span>
    </span>
  );
}

export function KurzLeiste({ ergebnis }: { ergebnis: Ergebnis }) {
  const v = ergebnis.vermietung;
  const e = ergebnis.eigennutzung;
  const noetig = ergebnis.umkehr?.noetigeMieteNachSteuern;
  return (
    <a
      href="#ergebnis"
      aria-label="Zum Ergebnis"
      data-kurzleiste
      data-klebt-unten
      className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-rand bg-flaeche/95 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-karte backdrop-blur lg:hidden"
    >
      <span className="grid min-w-0 flex-1 grid-cols-3 gap-2">
        <Teil name="Monatsrate" wert={formatiereCent(ergebnis.finanzierung.rateGesamtCent)} />
        {v ? (
          <Teil name="Überschuss n. St." wert={formatiereCent(v.ueberschussNachSteuernMonatCent)} ton={v.ueberschussNachSteuernMonatCent < 0 ? "schlecht" : "gut"} />
        ) : (
          <Teil name="Belastung" wert={e ? formatiereCent(e.belastungMonatCent) : "–"} />
        )}
        {noetig ? <Teil name="Nötige Miete" wert={noetig.status === "ok" ? formatiereCent(noetig.wertCent) : "–"} /> : <Teil name="Mehr als bisher" wert={e ? formatiereCent(e.mehrbelastungMonatCent) : "–"} />}
      </span>
      <ChevronDown className="size-5 shrink-0 text-gedaempft" aria-hidden />
    </a>
  );
}
