"use client";

// Aktionen im Seitenkopf (Paket „verdichten“): am Handy eine Hauptaktion und „Weitere Aktionen“, am Rechner bis zu vier nebeneinander.
// Regel: src/lib/kopf-aktionen.ts, umgesetzt in globals.css. Die Knöpfe müssen direkte Kinder sein (Fragmente ja, keine Hülle): Nur dann
// kann die Regel sie zählen und das Menü sie finden. Bausteine mit eigener Hülle fragen `ImSeitenkopf`; in der Entwicklung meldet die
// Konsole eine vergessene Hülle, der Browser-Durchlauf schlägt dann an.

import { EllipsisVertical } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { menueReihenfolge } from "@/lib/kopf-aktionen";
import { AktionsMenue, leseEintrag, type MenueEintrag } from "./aktions-menue";
import { ImSeitenkopf } from "./im-seitenkopf";
import { useNachholen } from "./nachholen";
import { fensterArt, type FensterArt } from "./auswahl-fenster";

const TITEL = "Weitere Aktionen";

export function KopfAktionen({ children }: { children: ReactNode }) {
  const id = useId();
  const leiste = useRef<HTMLDivElement>(null);
  const oeffner = useRef<HTMLButtonElement>(null);
  const nachholen = useNachholen(oeffner);
  const [menue, setMenue] = useState<{ art: FensterArt; eintraege: MenueEintrag[] } | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const huelle = [...(leiste.current?.children ?? [])].find((k) => !k.matches("a, button, dialog, [role='menu']") && k.querySelector("a, button"));
    if (huelle) console.error("Seitenkopf: Aktionen stecken in einer Hülle und fehlen im Menü „Weitere Aktionen“.", huelle.outerHTML.slice(0, 200));
  }, [children]);

  const schliesse = (fokus: boolean) => {
    flushSync(() => setMenue(null));
    if (fokus) oeffner.current?.focus({ preventScroll: true });
  };
  const oeffne = () => {
    const verborgen = [...(leiste.current?.querySelectorAll<HTMLElement>(":scope > :is(a, button):not(.kopf-mehr)") ?? [])].filter((k) => !k.checkVisibility());
    setMenue({ art: fensterArt(), eintraege: menueReihenfolge(verborgen.map(leseEintrag)) });
  };

  return (
    <div ref={leiste} data-kopfaktionen className="kopf-aktionen order-3 flex max-w-full shrink-0 flex-wrap items-center gap-2">
      <ImSeitenkopf value>{children}</ImSeitenkopf>
      <button
        {...nachholen}
        type="button"
        data-aktionsmenue
        aria-haspopup="menu"
        aria-expanded={menue !== null}
        aria-controls={menue ? id : undefined}
        aria-label={TITEL}
        title={TITEL}
        onClick={() => (menue ? schliesse(false) : oeffne())}
        className="kopf-mehr size-11 shrink-0 items-center justify-center rounded-lg border border-rand bg-flaeche text-text shadow-karte hover:border-rand-stark hover:bg-flaeche-2"
      >
        <EllipsisVertical className="size-5" aria-hidden />
      </button>
      {menue && <AktionsMenue eintraege={menue.eintraege} titel={TITEL} art={menue.art} id={id} oeffner={oeffner} onSchliesse={schliesse} />}
    </div>
  );
}
