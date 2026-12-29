"use client";

// Sprung zu einem Eintrag (Paket „startseite“): Führt eine Adresse mit Anker auf ein Element mit `data-ziel` (Zeile einer Aufgabe, eines Vertrags,
// eines Darlehens, Abschnitt einer Detailseite), steht es im Bild und ist kurz hervorgehoben. Eingeklappte Zeilen klappt ihre Hülle auf.
//
// `:target` allein genügt nicht: Browser setzen es bei Seitenwechseln ohne Neuladen nicht. Hervorgehoben wird über die Web-Animations-
// Schnittstelle statt über ein Attribut, damit nichts der Hydrierung in die Quere kommt. Bei `prefers-reduced-motion` steht die Farbe einfach
// eine Weile und verschwindet dann, ohne Übergang.

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ZEIGE_ZIEL } from "@/lib/ziel";

const DAUER_MS = 3500;
/** So lange wird auf das Ziel gewartet (Inhalte, die nachgeladen werden). */
const WARTEN_MS = 8000;

function hebeHervor(el: HTMLElement) {
  const an = { backgroundColor: "var(--akzent-weich)", outline: "2px solid var(--akzent)", outlineOffset: "-2px", borderRadius: "0.5rem" };
  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const aus = { backgroundColor: "transparent", outline: "2px solid transparent", outlineOffset: "-2px", borderRadius: "0.5rem" };
  el.animate(ruhig ? [an, an] : [an, { ...an, offset: 0.7 }, aus], { duration: DAUER_MS, id: "ziel" });
}

function zielAusAdresse(): HTMLElement | null {
  let id = window.location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  const el = id ? document.getElementById(id) : null;
  return el?.hasAttribute("data-ziel") ? el : null;
}

export function ZielMarkierung() {
  const pfad = usePathname();
  const suche = useSearchParams().toString();
  useEffect(() => {
    let bild = 0;
    const springe = () => {
      cancelAnimationFrame(bild);
      if (!window.location.hash) return;
      const bis = performance.now() + WARTEN_MS;
      const versuche = () => {
        const el = zielAusAdresse();
        if (el && el.getClientRects().length > 0) {
          // Eine Zeile in die Mitte (mit Umgebung), ein Abschnitt an den Anfang.
          el.scrollIntoView({ block: el.offsetHeight < window.innerHeight / 2 ? "center" : "start" });
          hebeHervor(el);
          return;
        }
        el?.dispatchEvent(new CustomEvent(ZEIGE_ZIEL, { bubbles: true }));
        if (performance.now() < bis) bild = requestAnimationFrame(versuche);
      };
      bild = requestAnimationFrame(versuche);
    };
    springe();
    window.addEventListener("hashchange", springe);
    return () => {
      cancelAnimationFrame(bild);
      window.removeEventListener("hashchange", springe);
    };
  }, [pfad, suche]);
  return null;
}
