"use client";

import { CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";

const EREIGNIS = "immo-rueckmeldung";
const DAUER_MS = 3500;

/** Kurze Rückmeldung nach einer Aktion („Gespeichert“); erscheint unten und verschwindet von selbst. */
export function zeigeRueckmeldung(text: string) {
  window.dispatchEvent(new CustomEvent<string>(EREIGNIS, { detail: text }));
}

/**
 * Anzeige der Rückmeldungen (einmal je Seite, im Wurzel-Layout). Der Bereich mit `role="status"` steht immer im
 * Dokument, damit Screenreader neue Texte ansagen; sichtbar ist er nur mit Text.
 */
export function Rueckmeldungen() {
  const [meldung, setMeldung] = useState<{ text: string; nr: number } | null>(null);

  useEffect(() => {
    const zeigen = (e: Event) => setMeldung((alt) => ({ text: (e as CustomEvent<string>).detail, nr: (alt?.nr ?? 0) + 1 }));
    window.addEventListener(EREIGNIS, zeigen);
    return () => window.removeEventListener(EREIGNIS, zeigen);
  }, []);

  useEffect(() => {
    if (!meldung) return;
    const t = window.setTimeout(() => setMeldung(null), DAUER_MS);
    return () => window.clearTimeout(t);
  }, [meldung]);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      {meldung && (
        <p
          key={meldung.nr}
          className="flex items-center gap-2 rounded-lg border border-rand bg-flaeche px-4 py-2.5 text-sm font-medium text-text shadow-lg"
        >
          <CheckCircle2 className="size-4 shrink-0 text-akzent" aria-hidden />
          {meldung.text}
        </p>
      )}
    </div>
  );
}
