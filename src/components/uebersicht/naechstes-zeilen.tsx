// Zeilen von „Als Nächstes“ (Paket „startseite“), auch für „Außerdem offen“ unter „Was steht an“: was, wo, wann und ein Knopf zur Stelle. Der Knopf
// ist das einzige Ziel der Zeile; Aufgaben haben daneben „Erledigt“, Verträge
// „Diesmal nicht kündigen“.

import Link from "next/link";
import { ErledigtKnopf } from "@/components/aufgaben/erledigt-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { EntscheidungKnopf } from "@/components/vertraege/entscheidung-knopf";
import type { NaechstesAnzeige } from "@/server/dienste/als-naechstes";

/** Mit zwei Knöpfen (Aufgabe, Vertrag) reicht der Platz schmal nicht nebeneinander. */
const ZEILE = "max-sm:col-span-2";

export function NaechstesZeilen({ zeilen }: { zeilen: readonly NaechstesAnzeige[] }) {
  return (
    <ul className="divide-y divide-rand">
      {zeilen.map((z) => (
        <li key={z.schluessel} data-naechstes={z.quelle} className="@container px-5 py-3">
          {/* Schmal: Titel über die ganze Breite, darunter links wo und wann, rechts die Knöpfe. Breit: Knöpfe neben beidem. */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
            <p className="col-span-2 text-sm font-medium break-words @xl:col-span-1">{z.titel}</p>
            <div className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gedaempft", (z.aufgabe || z.vertrag) && ZEILE)}>
              {z.wann && <Abzeichen ton={z.wann.ton}>{z.wann.text}</Abzeichen>}
              {z.text && <span className="min-w-0 break-words">{z.text}</span>}
            </div>
            <div className={cn("flex flex-wrap items-start justify-end gap-2 @xl:col-start-2 @xl:row-span-2 @xl:row-start-1", (z.aufgabe || z.vertrag) && ZEILE)}>
              {z.aufgabe && <ErledigtKnopf aufgabe={z.aufgabe} />}
              {z.vertrag && <EntscheidungKnopf vertrag={z.vertrag} art="diesmal" termin={z.vertrag.termin} />}
              <Link href={z.ziel} className={buttonKlassen("sekundaer")}>
                {z.knopf}
                <span className="sr-only">: {z.titel}</span>
              </Link>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
