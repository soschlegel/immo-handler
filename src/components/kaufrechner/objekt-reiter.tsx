import Link from "next/link";
import { cn } from "@/lib/cn";

/** Reiter am Wohnobjekt (Paket „kaufrechner“): Übersicht und Kaufrechner als eigene Adressen. */
export function ObjektReiter({ wohnobjektId, aktiv }: { wohnobjektId: string; aktiv: "uebersicht" | "rechner" }) {
  const reiter = [
    { id: "uebersicht", text: "Übersicht", href: `/wohnobjekte/${wohnobjektId}` },
    { id: "rechner", text: "Kaufrechner", href: `/wohnobjekte/${wohnobjektId}/rechner` },
  ] as const;
  return (
    <nav aria-label="Bereiche des Wohnobjekts" className="mb-6 flex gap-1 border-b border-rand">
      {reiter.map((r) => (
        <Link
          key={r.id}
          href={r.href}
          aria-current={r.id === aktiv ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium",
            r.id === aktiv ? "border-akzent text-text" : "border-transparent text-gedaempft hover:text-text",
          )}
        >
          {r.text}
        </Link>
      ))}
    </nav>
  );
}
