"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { reiterKlassen, zielReiter } from "./reiter-stil";
import { useWaechter } from "@/components/formular/ungespeichert";
import { FORMULAR_PARAM } from "@/lib/formular/adresse";
import { useLeistenRand } from "./leisten-rand";

export interface Reiter {
  id: string;
  titel: ReactNode;
  inhalt: ReactNode;
}

/**
 * Reiter nach WAI-ARIA (Pfeiltasten, Pos1/Ende), alle Inhalte liegen schon vor. Der gewählte Reiter steht in der
 * Adresse (`?reiter=`, ohne neuen Verlaufseintrag und ohne Scrollen): Links auf einen Reiter derselben Seite und
 * „Zurück“ aus einer Unterseite landen dort. Passt die Leiste nicht, lässt sie sich waagerecht scrollen; ein Verlauf
 * am Rand zeigt weitere Reiter. Reiter, deren Inhalt der Server erst laden soll: `LinkReiter`.
 * Paket „klicks“: Jeder Reiter ist ein echter Link auf seine Adresse, der Server zeigt den passenden. So wirken sie auch, bevor die Seite
 * bereit ist, und ohne JavaScript; danach wechselt der Klick wie bisher ohne Laden.
 */
export function Reiter({
  reiter,
  start,
  param = "reiter",
  className,
}: {
  reiter: Reiter[];
  /** Vorgabe, wenn die Adresse keinen gültigen Reiter nennt */
  start?: string;
  param?: string;
  className?: string;
}) {
  const suche = useSearchParams();
  const waechter = useWaechter();
  const pfad = usePathname();
  const ausAdresse = suche.get(param);
  // Gewählter Reiter, gültig solange die Adresse (aus Sicht des Routers) dieselbe ist: Führt ein Link auf einen
  // anderen Reiter derselben Seite, gilt wieder die Adresse.
  const [gewaehlt, setGewaehlt] = useState<{ fuer: string | null; id: string } | null>(null);
  const ausLink = ausAdresse && reiter.some((r) => r.id === ausAdresse) ? ausAdresse : (start ?? reiter[0]?.id);
  const aktiv = gewaehlt && gewaehlt.fuer === ausAdresse ? gewaehlt.id : ausLink;
  const basis = useId();
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const leiste = useRef<HTMLDivElement>(null);
  const maske = useLeistenRand(leiste, aktiv, (el) => el.querySelector<HTMLElement>('[aria-selected="true"]'));

  // Ein offenes Detailfeld gehört zum bisherigen Reiter: beim Wechsel schließt es, bei geänderten Feldern nach Rückfrage.
  const waehle = (id: string) => (id === aktiv ? undefined : waechter.frage(() => wechsle(id)));

  const href = (id: string) => {
    const p = new URLSearchParams(suche.toString());
    p.set(param, id);
    p.delete(FORMULAR_PARAM);
    return `${pfad}?${p.toString()}`;
  };

  function wechsle(id: string) {
    setGewaehlt({ fuer: ausAdresse, id });
    // Adresse ohne neuen Verlaufseintrag und ohne Server-Anfrage ersetzen (Lesezeichen, „Zurück“ aus Unterseiten).
    window.history.replaceState(null, "", `${href(id)}${window.location.hash}`);
  }

  function klick(e: MouseEvent, id: string) {
    // Neuer Tab oder Fenster: dem Browser überlassen.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    waehle(id);
  }

  function taste(e: KeyboardEvent, index: number, id: string) {
    // Die Leertaste öffnet einen Link nicht von selbst, einen Reiter schon.
    if (e.key === " ") {
      e.preventDefault();
      waehle(id);
      return;
    }
    const ziel = zielReiter(e.key, index, reiter.length);
    if (ziel === undefined) return;
    e.preventDefault();
    waehle(reiter[ziel].id);
    links.current[ziel]?.focus();
  }

  return (
    <div className={className}>
      <div
        ref={leiste}
        role="tablist"
        className="relative flex gap-1 overflow-x-auto border-b border-rand [scrollbar-width:thin]"
        style={{ maskImage: maske }}
      >
        {reiter.map((r, i) => {
          const istAktiv = r.id === aktiv;
          return (
            <a
              key={r.id}
              ref={(el) => {
                links.current[i] = el;
              }}
              href={href(r.id)}
              id={`${basis}-reiter-${r.id}`}
              role="tab"
              aria-selected={istAktiv}
              aria-controls={`${basis}-inhalt-${r.id}`}
              tabIndex={istAktiv ? 0 : -1}
              onClick={(e) => klick(e, r.id)}
              onKeyDown={(e) => taste(e, i, r.id)}
              className={reiterKlassen(istAktiv)}
            >
              {r.titel}
            </a>
          );
        })}
      </div>
      {reiter.map((r) => (
        <div
          key={r.id}
          id={`${basis}-inhalt-${r.id}`}
          role="tabpanel"
          aria-labelledby={`${basis}-reiter-${r.id}`}
          hidden={r.id !== aktiv}
          tabIndex={0}
          className="pt-5 focus-visible:outline-none"
        >
          {r.inhalt}
        </div>
      ))}
    </div>
  );
}
