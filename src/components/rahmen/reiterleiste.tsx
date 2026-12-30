"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { SegmentLeiste } from "@/components/ui/segment-leiste";
import { reiterleisteFuer } from "./navigation";

/**
 * Reiter eines Menüpunkts über der Seite (Paket „navigation“): wechselt zwischen den bestehenden Adressen der
 * zusammengefassten Seiten (z. B. Wohnobjekte | Einheiten). Nur auf der Seite eines Reiters selbst, nicht auf
 * Unterseiten. Am Handy scrollt die Leiste waagerecht, ohne die Seite zu verbreitern.
 */
export function Reiterleiste({ eingang }: { eingang: number | null }) {
  const pfad = usePathname();
  const suche = useSearchParams();
  const { ansicht } = usePersoenlich();
  const leiste = reiterleisteFuer(pfad, suche, { eingang: eingang !== null }, ansicht);
  if (!leiste) return null;
  return (
    <SegmentLeiste
      // Je Menüpunkt eine eigene Leiste: Gemessen und gerückt wird beim Erscheinen.
      key={leiste.punkt.id}
      name={`Bereich ${leiste.punkt.titel}`}
      testId="reiterleiste"
      className="-mt-1 mb-3 sm:-mt-2 sm:mb-5 lg:-mt-4"
      dicht={leiste.punkt.dicht}
      aktiv={leiste.aktiv}
      segmente={leiste.reiter.map((r) => ({
        id: r.id,
        href: r.href,
        inhalt: (
          <>
            {r.titel}
            {r.zaehler === "eingang" && !!eingang && (
              <span className="min-w-5 rounded-full bg-akzent px-1.5 text-center text-xs leading-5 font-semibold text-akzent-text" aria-label={`${eingang} Einträge`}>
                {eingang}
              </span>
            )}
          </>
        ),
      }))}
    />
  );
}
