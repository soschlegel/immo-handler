"use client";

import { Building2, Plus } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { SegmentLeiste } from "@/components/ui/segment-leiste";
import { Verweis } from "@/components/ui/verweis";
import { aktivesZiel, type EinheitLeisteDaten } from "@/lib/einheit-leiste";

/** Zwei Zeilen: wo man ist (Einheit und Objekt), darunter die Ziele. Gibt es nur die Einheit selbst, bleibt die erste Zeile. */
export function EinheitLeisteAnzeige({ daten }: { daten: EinheitLeisteDaten }) {
  const pfad = usePathname();
  const reiter = useSearchParams().get("reiter");
  const { einheit, objekt, ziele, alleMieter } = daten;
  const aktiv = aktivesZiel(ziele, pfad, reiter);
  return (
    <div className="-mt-3 mb-3 flex flex-col gap-0.5 border-b border-rand pb-2 sm:-mt-4 sm:mb-6 sm:gap-1 sm:pb-3 print:hidden" data-testid="einheit-leiste">
      <div className="flex min-h-10 min-w-0 items-center gap-2 text-sm">
        <Building2 className="size-4 shrink-0 text-gedaempft" aria-hidden />
        <Verweis imText href={`/wohnungen/${einheit.id}`} className="max-w-[60%] min-w-0 shrink-0 truncate py-2.5 font-semibold">
          {einheit.bezeichnung}
        </Verweis>
        <span aria-hidden className="text-gedaempft">
          ·
        </span>
        <Verweis imText href={`/wohnobjekte/${objekt.id}`} className="min-w-0 truncate py-2.5">
          {objekt.name}
        </Verweis>
        {alleMieter && (
          <Verweis imText href={alleMieter.href} className="ml-auto shrink-0 py-2.5 pl-2">{`Alle Mieter (${alleMieter.anzahl})`}</Verweis>
        )}
      </div>
      {ziele.length > 1 && (
        <SegmentLeiste
          name={`Seiten zu ${einheit.bezeichnung}`}
          aktiv={aktiv?.id ?? null}
          aktivIstSeite={aktiv?.seite}
          segmente={ziele.map((z) => ({
            id: z.id,
            href: z.href,
            inhalt: (
              <>
                {z.neu && <Plus className="size-4 shrink-0" aria-hidden />}
                <span className="max-w-40 truncate sm:max-w-80">{z.text}</span>
                {/* Leerzeichen für Vorleseprogramme; in der Zeile trennt der Abstand */}
                {z.zusatz && <span className="font-normal text-gedaempft">{` ${z.zusatz}`}</span>}
              </>
            ),
          }))}
        />
      )}
    </div>
  );
}
