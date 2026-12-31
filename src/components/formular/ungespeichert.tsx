"use client";

// Schutz vor stillem Verlust (Paket „detailfeld“): Hat ein Detailfeld oder eine Formularseite geänderte Felder, fragt die
// App vor dem Verlassen „Änderungen verwerfen?“ – bei Links, „Zurück“ im Browser, Schließen und beim Wechsel auf einen
// anderen Eintrag. Neuladen und Schließen des Fensters fragt der Browser selbst (`beforeunload`).
//
// Formulare melden sich nur über `useUngespeichert` (Paket „reste“). Jedes meldet für sich: Das Aufräumen eines geschlossenen Formulars löscht nie
// die Eingabe eines anderen, und Seite und Detailfeld sind getrennt (`verlaesst` in src/lib/formular/ungespeichert.ts).

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { schonGetippt, verlaesst, type FormularArt } from "@/lib/formular/ungespeichert";

/** Ein offenes Formular; `geaendert` überdauert das Aufräumen und Neueinrichten des StrictMode. */
interface Quelle {
  art: FormularArt;
  geaendert: boolean;
}

interface Stand {
  titel?: string;
  url: string;
  zustand: unknown;
}

export interface Waechter {
  /** Nur für `useUngespeichert`: Formular an- oder abmelden, das geänderte Felder hat. */
  melde: (quelle: Quelle, titel: string | undefined, offen: boolean) => void;
  /** Eingaben der Formulare dieser Art gelten als erledigt (gespeichert oder bewusst verworfen). */
  erledigt: (art: FormularArt) => void;
  /** Führt `weiter` aus, bei geänderten Feldern erst nach Rückfrage; mit `nur` zählt allein das Formular dieser Art. */
  frage: (weiter: () => void, nur?: FormularArt) => void;
}

const WaechterKontext = createContext<Waechter>({ melde: () => {}, erledigt: () => {}, frage: (weiter) => weiter() });

export const useWaechter = () => useContext(WaechterKontext);

/**
 * Meldet ein Formular mit geänderten Feldern an den Wächter; das Ergebnis `melde(true | false)` gehört an `onInput`/`onChange` bzw. hinter das
 * Speichern. Formulare, die ihren Stand selbst vergleichen, geben stattdessen `geaendert` mit. `bereich`: Element mit den Feldern, deren Eingaben vor
 * der Hydrierung zählen sollen.
 *
 * `useLayoutEffect`, nicht `useEffect`: Es räumt auf, bevor die nächste Seite steht, und richtet ein, bevor die Felder zu sehen sind. Ein gewöhnlicher
 * Effekt folgt erst danach und nahm eine schon begonnene Eingabe zurück.
 */
export function useUngespeichert(titel?: string, o: { art?: FormularArt; geaendert?: boolean; bereich?: RefObject<HTMLElement | null> } = {}): (geaendert: boolean) => void {
  const { art = "seite", geaendert, bereich } = o;
  const { melde } = useContext(WaechterKontext);
  const quelle = useRef<Quelle>({ art, geaendert: false });
  const geprueft = useRef(false);

  useLayoutEffect(() => {
    const q = quelle.current;
    if (!geprueft.current) {
      geprueft.current = true;
      if (bereich?.current && schonGetippt(bereich.current.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea"))) q.geaendert = true;
    }
    if (q.geaendert) melde(q, titel, true);
    return () => melde(q, titel, false);
  }, [melde, titel, bereich]);

  const setze = useCallback(
    (ja: boolean) => {
      quelle.current.geaendert = ja;
      melde(quelle.current, titel, ja);
    },
    [melde, titel],
  );
  useLayoutEffect(() => {
    if (geaendert !== undefined) setze(geaendert);
  }, [geaendert, setze]);
  return setze;
}

const vorEntladen = (e: BeforeUnloadEvent) => e.preventDefault();

export function UngespeichertProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const offene = useRef(new Map<Quelle, Stand>());
  const [rueckfrage, setRueckfrage] = useState<{ weiter: () => void; titel?: string; nur?: FormularArt } | null>(null);

  const melde = useCallback((quelle: Quelle, titel: string | undefined, offen: boolean) => {
    // Adresse und Verlaufszustand des Formulars: „Zurück“ stellt sie bis zur Antwort auf die Rückfrage wieder her.
    if (offen) offene.current.set(quelle, { titel, url: window.location.href, zustand: window.history.state });
    else offene.current.delete(quelle);
    if (offene.current.size > 0) window.addEventListener("beforeunload", vorEntladen);
    else window.removeEventListener("beforeunload", vorEntladen);
  }, []);

  const erledigt = useCallback((art?: FormularArt) => {
    for (const q of [...offene.current.keys()]) {
      if (art && q.art !== art) continue;
      q.geaendert = false;
      melde(q, undefined, false);
    }
  }, [melde]);

  /** Das geänderte Formular, das ein Wechsel verlässt; das Detailfeld liegt obenauf und wird zuerst genannt. */
  const betroffen = useCallback((passt: (art: FormularArt, stand: Stand) => boolean) => {
    const treffer = [...offene.current].filter(([q, s]) => passt(q.art, s));
    return (treffer.find(([q]) => q.art === "detailfeld") ?? treffer.at(-1))?.[1];
  }, []);

  const frage = useCallback(
    (weiter: () => void, nur?: FormularArt) => {
      const stand = betroffen((art) => !nur || art === nur);
      if (stand) setRueckfrage({ weiter, titel: stand.titel, nur });
      else weiter();
    },
    [betroffen],
  );

  useEffect(() => {
    const beiKlick = (e: MouseEvent) => {
      if (offene.current.size === 0 || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const ziel = new URL(link.href, window.location.href);
      // Fremde Adressen und Dateien laden das Dokument neu bzw. laden herunter: Das regelt `beforeunload`.
      if (ziel.origin !== window.location.origin || ziel.pathname.startsWith("/api/")) return;
      if (!betroffen((art) => verlaesst(art, window.location.href, ziel.href))) return;
      e.preventDefault();
      e.stopPropagation();
      frage(() => router.push(`${ziel.pathname}${ziel.search}${ziel.hash}`), verlaesst("seite", window.location.href, ziel.href) ? undefined : "detailfeld");
    };
    // Vor dem Router (Fangphase): „Zurück“ rückgängig machen, fragen, nach „Verwerfen“ denselben Schritt gehen.
    const beiZurueck = (e: PopStateEvent) => {
      const stand = betroffen((art, s) => verlaesst(art, s.url, window.location.href));
      if (!stand) return;
      const nur = verlaesst("seite", stand.url, window.location.href) ? undefined : "detailfeld";
      e.stopImmediatePropagation();
      window.history.pushState(stand.zustand, "", stand.url);
      frage(() => window.history.back(), nur);
    };
    document.addEventListener("click", beiKlick, true);
    window.addEventListener("popstate", beiZurueck, true);
    return () => {
      document.removeEventListener("click", beiKlick, true);
      window.removeEventListener("popstate", beiZurueck, true);
      window.removeEventListener("beforeunload", vorEntladen);
    };
  }, [betroffen, frage, router]);

  const wert = useMemo(() => ({ melde, erledigt, frage }), [melde, erledigt, frage]);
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
                erledigt(rueckfrage?.nur);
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
