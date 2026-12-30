import { ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { cn } from "@/lib/cn";
import { Verweis } from "@/components/ui/verweis";

/** Brotkrumen-Pfad; der letzte Eintrag ohne href ist die aktuelle Seite. */
export function Brotkrumen({ pfad }: { pfad: { text: string; href?: string }[] }) {
  return (
    <>
      {/* Im Ausdruck als Text, ohne die offene Seite: Die steht als Titel darunter. */}
      <div data-druck-text={pfad.filter((teil) => teil.href).map((teil) => teil.text).join(" › ")} />
      <nav aria-label="Brotkrumen">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-gedaempft">
          {pfad.map((teil, i) => (
            <Fragment key={i}>
              {i > 0 && (
                <li aria-hidden className={cn(!teil.href && "brotkrume-hier")}>
                  <ChevronRight className="size-3.5" />
                </li>
              )}
              <li className={cn("min-w-0", !teil.href && "brotkrume-hier")}>
                {teil.href ? (
                  <Verweis imText href={teil.href} className="py-2.5 hover:text-text">{teil.text}</Verweis>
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
    </>
  );
}
