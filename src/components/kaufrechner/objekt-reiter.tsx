import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Akteur } from "@/server/access/regeln";
import { kaufInhaltAmObjekt } from "@/server/dienste/kauf-reiter";

export type ObjektReiterId = "uebersicht" | "rechner" | "vorschlaege" | "zustand" | "besichtigung" | "unterlagen";

/**
 * Reiter am Wohnobjekt (Pakete „kaufrechner“, „kauf2“, „kauf3“): Übersicht, Kaufrechner, Exposé/Vorschläge, Zustand,
 * bei Kandidaten Besichtigung und Unterlagen als eigene
 * Adressen. Kaufrechner und Vorschläge gehören zu den Einträgen am Objekt: Wer nur einzelne Einheiten sieht (Hülle),
 * bekommt sie nicht als Link (die Seiten antworten dort mit 404). Ein einzelner Reiter wird nicht gezeigt.
 * Paket „schnell“: Im Bestand erscheinen Kaufrechner, Vorschläge, Besichtigung und Unterlagen nur, wenn es dazu Inhalt
 * gibt (oder der Reiter gerade offen ist); „Zustand“ bleibt. Die Adressen bleiben erreichbar.
 */
export async function ObjektReiter({
  akteur,
  wohnobjektId,
  aktiv,
  eintraege = true,
  kandidat = false,
}: {
  akteur: Akteur;
  wohnobjektId: string;
  aktiv: ObjektReiterId;
  /** Einträge am Objekt lesbar (nicht nur Hülle) */
  eintraege?: boolean;
  kandidat?: boolean;
}) {
  // Im Bestand: nur Reiter mit Inhalt (bzw. den offenen); beim Kandidaten alle.
  const inhalt = eintraege && !kandidat ? await kaufInhaltAmObjekt(akteur, wohnobjektId) : null;
  const zeigen = (id: "rechner" | "vorschlaege" | "besichtigung" | "unterlagen") => !inhalt || inhalt[id] || aktiv === id;
  const alle = [
    { id: "uebersicht", text: "Übersicht", href: `/wohnobjekte/${wohnobjektId}`, da: true },
    ...(eintraege
      ? [
          { id: "rechner", text: "Kaufrechner", href: `/wohnobjekte/${wohnobjektId}/rechner`, da: zeigen("rechner") },
          { id: "vorschlaege", text: kandidat ? "Exposé" : "Vorschläge", href: `/wohnobjekte/${wohnobjektId}/vorschlaege`, da: zeigen("vorschlaege") },
          // Paket „kauf3“: Zustand und Sanierung (auch im Bestand)
          { id: "zustand", text: "Zustand", href: `/wohnobjekte/${wohnobjektId}/zustand`, da: true },
          { id: "besichtigung", text: "Besichtigung", href: `/wohnobjekte/${wohnobjektId}/besichtigung`, da: kandidat || zeigen("besichtigung") },
          { id: "unterlagen", text: "Unterlagen", href: `/wohnobjekte/${wohnobjektId}/unterlagen`, da: kandidat || zeigen("unterlagen") },
        ]
      : []),
  ];
  const reiter = alle.filter((r) => r.da);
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
