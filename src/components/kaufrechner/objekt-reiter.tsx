import Link from "next/link";
import { cn } from "@/lib/cn";

export type ObjektReiterId = "uebersicht" | "rechner" | "vorschlaege" | "zustand" | "besichtigung" | "unterlagen";

/**
 * Reiter am Wohnobjekt (Pakete „kaufrechner“, „kauf2“, „kauf3“): Übersicht, Kaufrechner, Exposé/Vorschläge, Zustand,
 * bei Kandidaten Besichtigung und Unterlagen als eigene
 * Adressen. Kaufrechner und Vorschläge gehören zu den Einträgen am Objekt: Wer nur einzelne Einheiten sieht (Hülle),
 * bekommt sie nicht als Link (die Seiten antworten dort mit 404). Ein einzelner Reiter wird nicht gezeigt.
 */
export function ObjektReiter({
  wohnobjektId,
  aktiv,
  eintraege = true,
  kandidat = false,
}: {
  wohnobjektId: string;
  aktiv: ObjektReiterId;
  /** Einträge am Objekt lesbar (nicht nur Hülle) */
  eintraege?: boolean;
  kandidat?: boolean;
}) {
  const reiter = [
    { id: "uebersicht", text: "Übersicht", href: `/wohnobjekte/${wohnobjektId}` },
    ...(eintraege
      ? [
          { id: "rechner", text: "Kaufrechner", href: `/wohnobjekte/${wohnobjektId}/rechner` },
          { id: "vorschlaege", text: kandidat ? "Exposé" : "Vorschläge", href: `/wohnobjekte/${wohnobjektId}/vorschlaege` },
          // Paket „kauf3“: Zustand und Sanierung (auch im Bestand), Besichtigung und Unterlagen nur bei Kandidaten
          { id: "zustand", text: "Zustand", href: `/wohnobjekte/${wohnobjektId}/zustand` },
          ...(kandidat
            ? [
                { id: "besichtigung", text: "Besichtigung", href: `/wohnobjekte/${wohnobjektId}/besichtigung` },
                { id: "unterlagen", text: "Unterlagen", href: `/wohnobjekte/${wohnobjektId}/unterlagen` },
              ]
            : []),
        ]
      : []),
  ];
  if (reiter.length < 2) return null;
  return (
    <nav aria-label="Bereiche des Wohnobjekts" className="mb-6 flex gap-1 overflow-x-auto border-b border-rand">
      {reiter.map((r) => (
        <Link
          key={r.id}
          href={r.href}
          aria-current={r.id === aktiv ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium",
            r.id === aktiv ? "border-akzent text-text" : "border-transparent text-gedaempft hover:text-text",
          )}
        >
          {r.text}
        </Link>
      ))}
    </nav>
  );
}
