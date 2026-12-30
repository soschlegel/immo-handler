"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { istGekuerzt, knopfText, knopfZeigen, passtImmer } from "@/lib/klapptext";

/**
 * Langer Freitext in Listen: höchstens drei Zeilen, darunter „mehr anzeigen“/„weniger“.
 * Der Knopf erscheint nur, wenn der Text wirklich abgeschnitten ist (gemessen, auch nach
 * Größenänderung). Ohne JavaScript bleibt der Text gekürzt lesbar. Nicht in einen Link setzen.
 */
export function Klapptext({
  text,
  className,
  zeilenumbrueche = false,
}: {
  text: string;
  /** Klassen für den Text (Größe, Farbe, Abstand). */
  className?: string;
  /** Zeilenumbrüche des Textes erhalten (`whitespace-pre-line`). */
  zeilenumbrueche?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [offen, setOffen] = useState(false);
  const [gekuerzt, setGekuerzt] = useState(false);

  useEffect(() => {
    const el = ref.current;
    // Kurze Texte nicht messen: In langen Listen ist das der größte Teil (Paket „klicks“).
    if (!el || offen || passtImmer(text)) return;
    const messen = () => setGekuerzt(istGekuerzt(el.scrollHeight, el.clientHeight));
    if (typeof ResizeObserver === "undefined") {
      messen();
      return;
    }
    // Meldet sich auch zum ersten Mal von selbst, und zwar nach dem Layout: So erzwingt keine Zeile einer langen Liste ein eigenes.
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, [offen, text]);

  return (
    <div className="min-w-0" data-klapptext>
      <p
        id={id}
        ref={ref}
        className={cn(
          "lesebreite break-words",
          zeilenumbrueche && "whitespace-pre-line",
          !offen && "line-clamp-3 print:line-clamp-none",
          className,
        )}
      >
        {text}
      </p>
      {knopfZeigen(gekuerzt && !passtImmer(text), offen) && (
        <button
          type="button"
          aria-expanded={offen}
          aria-controls={id}
          onClick={() => setOffen((o) => !o)}
          className="-mx-1 inline-flex min-h-9 items-center rounded-sm px-1 text-xs font-medium text-akzent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-akzent sm:min-h-6 print:hidden"
        >
          {knopfText(offen)}
        </button>
      )}
    </div>
  );
}
