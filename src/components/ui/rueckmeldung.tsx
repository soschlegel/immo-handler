"use client";

import { CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

const EREIGNIS = "immo-rueckmeldung";
const DAUER_MS = 3500;
/** Anzeigedauer mit Aktion (z. B. „Rückgängig machen“), wenn nichts anderes angegeben ist. */
export const DAUER_MIT_AKTION_MS = 10_000;
/** Lange Texte (Hinweise mit Zahlen und Weg) bleiben so lange stehen, dass man sie lesen kann: 60 ms je Zeichen. */
const lesezeit = (text: string) => Math.min(20_000, Math.max(DAUER_MS, text.length * 60));

export interface RueckmeldungsAktion {
  /** Beschriftung des Knopfs, z. B. „Rückgängig machen“ */
  text: string;
  ausfuehren: () => void | Promise<void>;
}

interface Detail {
  text: string;
  aktion?: RueckmeldungsAktion;
  dauerMs?: number;
}

/**
 * Kurze Rückmeldung nach einer Aktion („Gespeichert“); erscheint unten und verschwindet von selbst. Optional mit einem
 * Knopf (Paket „einstieg“: „Rückgängig machen“) und eigener Anzeigedauer (mit Knopf standardmäßig 10 Sekunden).
 */
export function zeigeRueckmeldung(text: string, optionen: { aktion?: RueckmeldungsAktion; dauerMs?: number } = {}) {
  window.dispatchEvent(new CustomEvent<Detail>(EREIGNIS, { detail: { text, ...optionen } }));
}

/**
 * Anzeige der Rückmeldungen (einmal je Seite, im Wurzel-Layout). Der Bereich mit `role="status"` steht immer im
 * Dokument, damit Screenreader neue Texte ansagen; sichtbar ist er nur mit Text.
 */
export function Rueckmeldungen() {
  const [meldung, setMeldung] = useState<(Detail & { nr: number }) | null>(null);

  useEffect(() => {
    const zeigen = (e: Event) => setMeldung((alt) => ({ ...(e as CustomEvent<Detail>).detail, nr: (alt?.nr ?? 0) + 1 }));
    window.addEventListener(EREIGNIS, zeigen);
    return () => window.removeEventListener(EREIGNIS, zeigen);
  }, []);

  useEffect(() => {
    if (!meldung) return;
    const dauer = meldung.dauerMs ?? (meldung.aktion ? DAUER_MIT_AKTION_MS : lesezeit(meldung.text));
    const t = window.setTimeout(() => setMeldung(null), dauer);
    return () => window.clearTimeout(t);
  }, [meldung]);

  const aktion = meldung?.aktion;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+var(--leiste-unten))] z-50 flex justify-center px-4">
      {meldung && (
        <p
          key={meldung.nr}
          className={cn(
            "flex max-w-2xl items-center gap-2 rounded-lg border border-rand bg-flaeche px-4 py-2.5 text-sm font-medium text-text shadow-lg",
            aktion && "pointer-events-auto",
          )}
        >
          <CheckCircle2 className="size-4 shrink-0 text-akzent" aria-hidden />
          {meldung.text}
          {aktion && (
            <button
              type="button"
              onClick={() => {
                setMeldung(null);
                void aktion.ausfuehren();
              }}
              className="-my-1.5 ml-1 inline-flex min-h-10 items-center rounded-md px-3 font-semibold text-akzent underline-offset-4 hover:bg-flaeche-2 hover:underline focus-visible:outline-2 focus-visible:outline-akzent"
            >
              {aktion.text}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
