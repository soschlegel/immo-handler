// Unauffällige Links zu den öffentlichen Rechtsseiten: Fußzeile der Anmelde- und Einladungsseiten, Seitenleiste der
// App, Mieter-Bereich und die Rechtsseiten selbst.

import Link from "next/link";
import { cn } from "@/lib/cn";

export const RECHTLICHE_SEITEN = [
  { href: "/datenschutz", titel: "Datenschutz" },
  { href: "/nutzungsbedingungen", titel: "Nutzungsbedingungen" },
  { href: "/impressum", titel: "Impressum" },
] as const;

export function RechtlicheLinks({ className, aktuell }: { className?: string; aktuell?: string }) {
  return (
    <nav aria-label="Rechtliches" className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-gedaempft", className)}>
      {RECHTLICHE_SEITEN.map((s) => (
        <Link
          key={s.href}
          href={s.href}
          aria-current={aktuell === s.href ? "page" : undefined}
          className="underline-offset-4 hover:text-text hover:underline aria-[current=page]:font-medium aria-[current=page]:text-text"
        >
          {s.titel}
        </Link>
      ))}
    </nav>
  );
}
