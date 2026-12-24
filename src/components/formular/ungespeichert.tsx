"use client";

// Schutz vor stillem Verlust (Paket „detailfeld“): Hat ein Detailfeld oder eine Formularseite geänderte Felder, fragt die
// App vor dem Verlassen „Änderungen verwerfen?“ – bei Links, „Zurück“ im Browser, Schließen und beim Wechsel auf einen
// anderen Eintrag. Neuladen und Schließen des Fensters fragt der Browser selbst (`beforeunload`).

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { nurAnker } from "@/lib/formular/adresse";

export interface Waechter {
  /** Offenes Formular meldet, ob Felder geändert sind; `false` nach Speichern, Verwerfen und beim Aushängen. */
  melde: (geaendert: boolean, titel?: string) => void;
  /** Führt `weiter` aus, bei geänderten Feldern erst nach Rückfrage. */
  frage: (weiter: () => void) => void;
}

const WaechterKontext = createContext<Waechter>({ melde: () => {}, frage: (weiter) => weiter() });

export const useWaechter = () => useContext(WaechterKontext);

const vorEntladen = (e: BeforeUnloadEvent) => e.preventDefault();

export function UngespeichertProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const geaendert = useRef<{ titel?: string; url: string; zustand: unknown } | null>(null);
  const [rueckfrage, setRueckfrage] = useState<{ weiter: () => void; titel?: string } | null>(null);

  const melde = useCallback((ja: boolean, titel?: string) => {
    if (ja) {
      if (!geaendert.current) window.addEventListener("beforeunload", vorEntladen);
      // Adresse und Verlaufszustand des Formulars: „Zurück“ stellt sie bis zur Antwort auf die Rückfrage wieder her.
      geaendert.current = { titel, url: window.location.href, zustand: window.history.state };
    } else {
      geaendert.current = null;
      window.removeEventListener("beforeunload", vorEntladen);
    }
  }, []);

  const frage = useCallback((weiter: () => void) => {
    if (!geaendert.current) weiter();
    else setRueckfrage({ weiter, titel: geaendert.current.titel });
  }, []);

  useEffect(() => {
    const beiKlick = (e: MouseEvent) => {
      if (!geaendert.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const ziel = new URL(link.href, window.location.href);
      // Fremde Adressen und Dateien laden das Dokument neu bzw. laden herunter: Das regelt `beforeunload`.
      if (ziel.origin !== window.location.origin || ziel.pathname.startsWith("/api/") || nurAnker(window.location.href, ziel.href)) return;
      e.preventDefault();
      e.stopPropagation();
      frage(() => router.push(`${ziel.pathname}${ziel.search}${ziel.hash}`));
    };
    // Vor dem Router (Fangphase): „Zurück“ rückgängig machen, fragen, nach „Verwerfen“ denselben Schritt gehen.
    const beiZurueck = (e: PopStateEvent) => {
      const stand = geaendert.current;
      if (!stand || nurAnker(stand.url, window.location.href)) return;
      e.stopImmediatePropagation();
      window.history.pushState(stand.zustand, "", stand.url);
      frage(() => window.history.back());
    };
    document.addEventListener("click", beiKlick, true);
    window.addEventListener("popstate", beiZurueck, true);
    return () => {
      document.removeEventListener("click", beiKlick, true);
      window.removeEventListener("popstate", beiZurueck, true);
      window.removeEventListener("beforeunload", vorEntladen);
    };
  }, [frage, router]);

  const wert = useMemo(() => ({ melde, frage }), [melde, frage]);
  return (
    <WaechterKontext.Provider value={wert}>
      {children}
      <Dialog
        offen={rueckfrage !== null}
        onSchliessen={() => setRueckfrage(null)}
        titel="Änderungen verwerfen?"
        className="max-w-md"
        aktionen={
          <>
            <Button variante="sekundaer" onClick={() => setRueckfrage(null)}>
              Weiter bearbeiten
            </Button>
            <Button
              variante="gefahr"
              onClick={() => {
                const weiter = rueckfrage?.weiter;
                melde(false);
                setRueckfrage(null);
                weiter?.();
              }}
            >
              Änderungen verwerfen
            </Button>
          </>
        }
      >
        {rueckfrage && <p>{rueckfrage.titel ? `Die Eingaben in „${rueckfrage.titel}“ sind noch nicht gespeichert.` : "Ihre Eingaben sind noch nicht gespeichert."}</p>}
      </Dialog>
    </WaechterKontext.Provider>
  );
}
