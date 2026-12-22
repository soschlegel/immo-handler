// Geführter Einstieg für den ersten Tag (Paket „einstieg“): Schritte mit Stand; der nächste offene Schritt führt zur
// Stelle mit dem vorhandenen Dialog. Regeln: src/lib/einrichtung/erste-schritte.ts.

import { ArrowRight, CheckCircle2, Circle, MinusCircle } from "lucide-react";
import Link from "next/link";
import type { Schritt } from "@/lib/einrichtung/erste-schritte";
import { buttonKlassen } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function ErsteSchritteListe({ schritte, naechster }: { schritte: Schritt[]; naechster: Schritt | null }) {
  return (
    <ol className="flex flex-col gap-1" data-erste-schritte>
      {schritte.map((s, i) => {
        const aktiv = naechster?.id === s.id;
        const Icon = s.stand === "erledigt" ? CheckCircle2 : s.stand === "entfaellt" ? MinusCircle : Circle;
        return (
          <li
            key={s.id}
            data-schritt={s.id}
            data-stand={s.stand}
            className={cn("flex items-start gap-3 rounded-lg px-3 py-2.5", aktiv && "bg-akzent-weich/60")}
          >
            <Icon className={cn("mt-0.5 size-5 shrink-0", s.stand === "erledigt" ? "text-erfolg" : aktiv ? "text-akzent" : "text-gedaempft")} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-medium", s.stand !== "offen" && "text-gedaempft")}>
                <span className="sr-only">
                  Schritt {i + 1}, {s.stand === "erledigt" ? "erledigt" : s.stand === "entfaellt" ? "entfällt" : "offen"}:{" "}
                </span>
                {s.titel}
              </p>
              {s.stand === "offen" && <p className="mt-0.5 text-xs text-gedaempft">{s.text}</p>}
              {aktiv && (
                <Link href={s.href} className={cn(buttonKlassen("primaer", "klein"), "mt-2")}>
                  {s.knopf}
                  <ArrowRight aria-hidden />
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
