"use client";

// Aktionen einer Tabellenzeile (Paket „optik“): in breiten Tabellen die Symbol-Knöpfe nebeneinander, in schmalen (unter
// 32 rem, dann ist die Zeile eine Karte) ein Drei-Punkte-Menü mit Text. Die Knöpfe gibt es nur einmal: Das Menü liest
// beim Öffnen, welche da sind (`data-menue` als kurzer Text, sonst ihr Name), und löst sie aus. So bleiben Dialoge,
// Detailfeld und die Erklärung gesperrter Aktionen unverändert.

import { EllipsisVertical, Lock, Pencil, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface Eintrag {
  text: string;
  name: string;
  gesperrt: boolean;
  loeschen: boolean;
  aus: () => void;
}

export function ZeilenAktionen({ name, children }: { /** Eintrag, zu dem das Menü gehört, z. B. „Grundsteuer 2025 WE 1“ */ name: string; children: ReactNode }) {
  const id = useId();
  const knoepfe = useRef<HTMLDivElement>(null);
  const menue = useRef<HTMLDivElement>(null);
  const oeffner = useRef<HTMLButtonElement>(null);
  const [eintraege, setEintraege] = useState<Eintrag[] | null>(null);

  const schliesse = (fokus: boolean) => {
    setEintraege(null);
    if (fokus) oeffner.current?.focus();
  };
  const oeffne = () => {
    setEintraege(
      [...(knoepfe.current?.querySelectorAll<HTMLButtonElement>(":scope > button") ?? [])].map((k) => {
        const text = k.dataset.menue ?? k.textContent?.trim() ?? "";
        const voll = k.getAttribute("aria-label") ?? text;
        return { text, name: voll, gesperrt: "gesperrt" in k.dataset, loeschen: text === "Löschen", aus: () => k.click() };
      }),
    );
  };

  useEffect(() => {
    const el = menue.current;
    if (!eintraege || !el) return;
    el.showPopover();
    const r = oeffner.current!.getBoundingClientRect();
    const hoch = r.bottom + el.offsetHeight + 8 > innerHeight;
    el.style.top = `${hoch ? Math.max(8, r.top - el.offsetHeight - 4) : r.bottom + 4}px`;
    el.style.left = `${Math.max(8, r.right - el.offsetWidth)}px`;
    el.querySelector<HTMLElement>("[role='menuitem']")?.focus({ preventScroll: true });
    const daneben = (e: Event) => {
      const ziel = e.target as Node;
      if (!el.contains(ziel) && !oeffner.current?.contains(ziel)) setEintraege(null);
    };
    // Beim Scrollen schließen, aber erst, wenn sich der Knopf wirklich wegbewegt: Ein Nachlaufen vom Antippen zählt nicht.
    const gescrollt = () => {
      const jetzt = oeffner.current?.getBoundingClientRect();
      if (!jetzt || Math.abs(jetzt.top - r.top) > 24) setEintraege(null);
    };
    document.addEventListener("pointerdown", daneben, true);
    window.addEventListener("scroll", gescrollt, true);
    return () => {
      document.removeEventListener("pointerdown", daneben, true);
      window.removeEventListener("scroll", gescrollt, true);
    };
  }, [eintraege]);

  const taste = (e: KeyboardEvent<HTMLDivElement>) => {
    const alle = [...e.currentTarget.querySelectorAll<HTMLElement>("[role='menuitem']")];
    const i = alle.indexOf(document.activeElement as HTMLElement);
    const ziel = { ArrowDown: (i + 1) % alle.length, ArrowUp: (i - 1 + alle.length) % alle.length, Home: 0, End: alle.length - 1 }[e.key];
    if (ziel !== undefined) {
      e.preventDefault();
      alle[ziel]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      schliesse(true);
    } else if (e.key === "Tab") schliesse(true);
  };

  return (
    <div className="flex justify-end">
      <div ref={knoepfe} data-zeilenaktionen className="-my-1 flex justify-end @max-lg:[&>button]:hidden">
        {children}
      </div>
      <button
        ref={oeffner}
        type="button"
        data-aktionsmenue
        aria-haspopup="menu"
        aria-expanded={eintraege !== null}
        aria-controls={eintraege ? id : undefined}
        aria-label={`Aktionen zu ${name}`}
        onClick={() => (eintraege ? schliesse(false) : oeffne())}
        className="-my-2.5 flex size-11 shrink-0 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text @lg:hidden"
      >
        <EllipsisVertical className="size-5" aria-hidden />
      </button>
      {eintraege && (
        <div
          ref={menue}
          id={id}
          popover="manual"
          role="menu"
          aria-label={`Aktionen zu ${name}`}
          onKeyDown={taste}
          className="fixed inset-auto m-0 min-w-48 rounded-xl border border-rand bg-flaeche p-1.5 text-left text-text shadow-2xl"
        >
          {eintraege.map((x) => {
            const Icon = x.gesperrt ? Lock : x.loeschen ? Trash2 : Pencil;
            return (
              <button
                key={x.name}
                type="button"
                role="menuitem"
                aria-label={x.name}
                onClick={() => {
                  // Zuerst zurück auf die drei Punkte: Dorthin geht der Fokus, wenn der Dialog wieder schließt.
                  schliesse(true);
                  x.aus();
                }}
                className={cn("flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-flaeche-2 focus-visible:bg-flaeche-2", x.loeschen && !x.gesperrt && "text-fehler")}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {x.text}
                {x.gesperrt && <span className="font-normal text-gedaempft">(gesperrt)</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
