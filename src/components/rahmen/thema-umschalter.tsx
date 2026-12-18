"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";

type Thema = "system" | "hell" | "dunkel";

const OPTIONEN: { wert: Thema; titel: string; icon: typeof Sun }[] = [
  { wert: "hell", titel: "Hell", icon: Sun },
  { wert: "system", titel: "Wie System", icon: Monitor },
  { wert: "dunkel", titel: "Dunkel", icon: Moon },
];

function anwenden(thema: Thema) {
  const dunkel =
    thema === "dunkel" || (thema === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dunkel);
}

function gespeichertesThema(): Thema {
  const wert = window.localStorage.getItem("thema");
  return wert === "hell" || wert === "dunkel" ? wert : "system";
}

const EREIGNIS = "thema-geaendert";

function abonnieren(rueckruf: () => void) {
  window.addEventListener(EREIGNIS, rueckruf);
  window.addEventListener("storage", rueckruf);
  return () => {
    window.removeEventListener(EREIGNIS, rueckruf);
    window.removeEventListener("storage", rueckruf);
  };
}

/** Umschalter Hell / System / Dunkel. Die Wahl liegt im localStorage. */
export function ThemaUmschalter({ className }: { className?: string }) {
  // Auf dem Server null, damit Server- und Client-Ausgabe übereinstimmen.
  const thema = useSyncExternalStore<Thema | null>(abonnieren, gespeichertesThema, () => null);

  useEffect(() => {
    if (thema !== "system") return;
    const medien = window.matchMedia("(prefers-color-scheme: dark)");
    const folgen = () => anwenden("system");
    medien.addEventListener("change", folgen);
    return () => medien.removeEventListener("change", folgen);
  }, [thema]);

  function waehlen(neu: Thema) {
    window.localStorage.setItem("thema", neu);
    anwenden(neu);
    window.dispatchEvent(new Event(EREIGNIS));
  }

  return (
    <div
      role="radiogroup"
      aria-label="Farbschema"
      className={cn("inline-flex rounded-lg border border-rand bg-flaeche-2/60 p-0.5", className)}
    >
      {OPTIONEN.map(({ wert, titel, icon: Icon }) => (
        <button
          key={wert}
          type="button"
          role="radio"
          aria-checked={thema === wert}
          aria-label={titel}
          title={titel}
          onClick={() => waehlen(wert)}
          className={cn(
            "flex size-7 items-center justify-center rounded-md transition-colors",
            thema === wert ? "bg-flaeche text-text shadow-karte" : "text-gedaempft hover:text-text",
          )}
        >
          <Icon className="size-3.5" aria-hidden />
        </button>
      ))}
    </div>
  );
}
