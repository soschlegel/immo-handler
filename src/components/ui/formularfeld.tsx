import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FeldEigenschaften {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
}

export interface FormularfeldProps {
  /** id des Eingabeelements; wird an das Kind weitergegeben. */
  id: string;
  beschriftung: ReactNode;
  hinweis?: ReactNode;
  fehler?: string | null;
  pflicht?: boolean;
  className?: string;
  /** Id der Hülle, damit Links von außen zum Feld springen (`feldAnker`) */
  anker?: string;
  /** Steht unter Hinweis und Fehler, z. B. ein Vorschlag mit Knopf. */
  zusatz?: ReactNode;
  /** Genau ein Eingabeelement (Eingabefeld, Auswahl, Textbereich). */
  children: ReactElement<FeldEigenschaften>;
}

/** Beschriftung, Eingabe, Hinweis und Fehlermeldung, korrekt verknüpft (Label, aria-describedby, aria-invalid). */
export function Formularfeld({ id, beschriftung, hinweis, fehler, pflicht, className, anker, zusatz, children }: FormularfeldProps) {
  const hinweisId = hinweis ? `${id}-hinweis` : undefined;
  const fehlerId = fehler ? `${id}-fehler` : undefined;
  const beschrieben = [hinweisId, fehlerId].filter(Boolean).join(" ") || undefined;

  const feld = isValidElement(children)
    ? cloneElement(children, {
        id,
        "aria-describedby": beschrieben,
        "aria-invalid": fehler ? true : undefined,
        required: pflicht || children.props.required,
      })
    : children;

  return (
    <div id={anker} className={cn("flex flex-col gap-1.5", anker && "scroll-mt-20", className)}>
      <label htmlFor={id} className="text-sm font-medium text-text">
        {beschriftung}
        {pflicht && (
          <span className="ml-0.5 text-fehler" aria-hidden>
            *
          </span>
        )}
      </label>
      {feld}
      {hinweis && (
        <p id={hinweisId} className="text-xs text-gedaempft">
          {hinweis}
        </p>
      )}
      {fehler && (
        <p id={fehlerId} role="alert" className="text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
      {zusatz}
    </div>
  );
}
