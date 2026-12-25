import { ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { Verweis } from "@/components/ui/verweis";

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
                <Verweis imText href={teil.href} className="hover:text-text">{teil.text}</Verweis>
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
