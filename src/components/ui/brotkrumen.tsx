import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";

/** Brotkrumen-Pfad; der letzte Eintrag ohne href ist die aktuelle Seite. */
export function Brotkrumen({ pfad }: { pfad: { text: string; href?: string }[] }) {
  return (
    <nav aria-label="Brotkrumen">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-gedaempft">
        {pfad.map((teil, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <li aria-hidden>
                <ChevronRight className="size-3.5" />
              </li>
            )}
            <li className="min-w-0">
              {teil.href ? (
                <Link href={teil.href} className="hover:text-text hover:underline underline-offset-4">
                  {teil.text}
                </Link>
              ) : (
                <span aria-current="page" className="text-text">
                  {teil.text}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
