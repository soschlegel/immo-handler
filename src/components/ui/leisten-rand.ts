import { useEffect, useRef, useState, type RefObject } from "react";

/** Verlauf an den Rändern einer Reiterleiste, wenn dort weitere Reiter verborgen sind (schmale Bildschirme). */
function randMaske(links: boolean, rechts: boolean): string | undefined {
  if (!links && !rechts) return undefined;
  return `linear-gradient(to right, ${links ? "transparent, black 2.5rem" : "black"}, ${rechts ? "black calc(100% - 2.5rem), transparent" : "black"})`;
}

/**
 * Für waagerecht scrollbare Reiterleisten (nur in Client-Komponenten): misst, ob links oder rechts Reiter verborgen
 * sind (Rückgabe: Maske für `style.maskImage`), und scrollt das Element `aktivFinden()` ins Bild, wenn sich
 * `aktivSchluessel` ändert – nur waagerecht, die Seite scrollt nicht mit. Die Leiste muss „relative“ sein.
 */
export function useLeistenRand(
  leiste: RefObject<HTMLElement | null>,
  aktivSchluessel: string | null | undefined,
  aktivFinden: (leiste: HTMLElement) => HTMLElement | null | undefined,
): string | undefined {
  const [rand, setRand] = useState({ links: false, rechts: false });
  /** zuletzt ins Bild gerückter Reiter; undefined: noch keiner */
  const gerueckt = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const el = leiste.current;
    if (!el) return;
    const messen = () => setRand({ links: el.scrollLeft > 2, rechts: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    messen();
    el.addEventListener("scroll", messen, { passive: true });
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(el);
    return () => {
      el.removeEventListener("scroll", messen);
      beobachter.disconnect();
    };
  }, [leiste]);

  // Nur der Schlüssel als Abhängigkeit: Das Messen am Rand rendert neu, das darf das Scrollen nicht zurücksetzen.
  useEffect(() => {
    const el = leiste.current;
    // Wer schon wischt, bevor die Seite bereit ist, behält seine Stelle: sonst springt die Leiste unter dem Finger zurück.
    const gewischt = gerueckt.current === undefined && el !== null && el.scrollLeft > 0;
    const schonDa = gerueckt.current === aktivSchluessel;
    gerueckt.current = aktivSchluessel ?? null;
    if (gewischt || schonDa) return;
    const ziel = el ? aktivFinden(el) : null;
    if (!el || !ziel) return;
    const links = ziel.offsetLeft;
    if (links < el.scrollLeft + 24) el.scrollTo({ left: Math.max(0, links - 24) });
    else if (links + ziel.offsetWidth > el.scrollLeft + el.clientWidth - 24) el.scrollTo({ left: links + ziel.offsetWidth - el.clientWidth + 24 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktivSchluessel]);

  return randMaske(rand.links, rand.rechts);
}
