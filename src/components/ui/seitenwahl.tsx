import Link from "next/link";
import { cn } from "@/lib/cn";
import { buttonKlassen } from "./button";

/**
 * Blättern unter einer Liste: „Seite x von y“ mit Links auf die Nachbarseiten. Zeitlich sortierte Listen (neueste
 * zuerst) heißen „Neuere“/„Ältere“, andere „Zurück“/„Weiter“. Ohne zweite Seite erscheint nichts.
 */
export function Seitenwahl({
  seite,
  seiten,
  href,
  zeitlich = false,
  className = "mt-4",
}: {
  seite: number;
  seiten: number;
  /** Adresse einer Seite (mit allen Filtern) */
  href: (seite: number) => string;
  zeitlich?: boolean;
  className?: string;
}) {
  if (seiten <= 1) return null;
  const [zurueck, weiter] = zeitlich ? ["Neuere", "Ältere"] : ["Zurück", "Weiter"];
  return (
    <>
      <div data-druck-text={`Seite ${seite} von ${seiten}; die übrigen Seiten der Liste sind nicht gedruckt.`} />
      <nav aria-label="Seiten" className={cn("flex items-center justify-between gap-3 text-sm", className)}>
        {seite > 1 ? (
          <Link href={href(seite - 1)} className={buttonKlassen("sekundaer", "klein")}>
            {zurueck}
          </Link>
        ) : (
          <span />
        )}
        <span className="text-gedaempft">
          Seite {seite} von {seiten}
        </span>
        {seite < seiten ? (
          <Link href={href(seite + 1)} className={buttonKlassen("sekundaer", "klein")}>
            {weiter}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </>
  );
}
