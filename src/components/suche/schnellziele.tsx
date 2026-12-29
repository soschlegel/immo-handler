import Link from "next/link";
import { buttonKlassen } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** Aussehen eines Schnellziels: am Handy 44 px hoch, damit benachbarte Ziele sicher zu treffen sind. */
export const SCHNELLZIEL_KLASSE = cn(buttonKlassen("sekundaer", "klein"), "max-w-full max-lg:h-auto max-lg:min-h-11 [&>span]:truncate");

/** Kurze Verweise neben einem Treffer der Suchseite, z. B. „Mietkonto · Mietvertrag · Dokumente“ (Paket „suche“). */
export function Schnellziele({ ziele, zu }: { ziele: readonly { text: string; href: string }[]; /** Name des Treffers, für Vorleseprogramme */ zu: string }) {
  if (ziele.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-2" aria-label={`Direkt zu ${zu}`}>
      {ziele.map((z) => (
        <li key={z.href} className="max-w-full">
          <Link href={z.href} className={SCHNELLZIEL_KLASSE}>
            <span>{z.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
