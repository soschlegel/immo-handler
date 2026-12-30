"use client";

// PIN eines Einladungslinks (Paket „interessenten“): die Abfrage vor dem Formular und das Verlängern der Freigabe, solange jemand
// etwas einträgt. Beide wissen nichts über den Link; geprüft wird im Dienst.

import { startTransition, useActionState, useRef, type ReactNode } from "react";
import { useBereit } from "@/components/formular/bereit";
import { START, type Aktion } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { PIN_STELLEN } from "@/lib/interessenten/arten";

export function PinFormular({ aktion }: { aktion: Aktion }) {
  const [zustand, ausloesen, laeuft] = useActionState(aktion, START);
  const bereit = useBereit();
  return (
    <form
      method="post"
      noValidate
      aria-label="Zugang zum Formular"
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const formular = e.currentTarget;
        const daten = new FormData(formular);
        startTransition(() => ausloesen(daten));
      }}
    >
      <Formularfeld id="pin" beschriftung="PIN" pflicht hinweis={`${PIN_STELLEN} Ziffern`} fehler={zustand.status === "fehler" ? (zustand.feldFehler?.pin ?? zustand.meldung) : undefined}>
        <Eingabefeld name="pin" inputMode="numeric" autoComplete="off" maxLength={PIN_STELLEN + 2} className="font-mono text-lg tracking-[0.3em]" />
      </Formularfeld>
      <Button type="submit" disabled={laeuft || !bereit}>
        {laeuft ? "Wird geprüft …" : "Weiter"}
      </Button>
    </form>
  );
}

const ABSTAND_MS = 5 * 60_000;

/** Verlängert die Freigabe beim Ausfüllen, höchstens alle fünf Minuten. Klappt es nicht, meldet es das nächste Speichern. */
export function FreigabeHalten({ verlaengern, children }: { verlaengern: () => Promise<void>; children: ReactNode }) {
  const zuletzt = useRef<number | null>(null);
  const eingabe = () => {
    const jetzt = Date.now();
    if (zuletzt.current !== null && jetzt - zuletzt.current < ABSTAND_MS) return;
    zuletzt.current = jetzt;
    startTransition(() => verlaengern().catch(() => undefined));
  };
  return (
    <div onInput={eingabe} className="flex min-w-0 flex-col gap-6">
      {children}
    </div>
  );
}
