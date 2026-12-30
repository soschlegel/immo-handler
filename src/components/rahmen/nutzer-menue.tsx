"use client";

import { ChevronsUpDown, LogOut, UserCog } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnsichtWahl } from "@/components/ansicht/ansicht-wahl";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { Abzeichen } from "@/components/ui/abzeichen";
import { NACHHOLEN } from "@/components/ui/nachholen";
import { ANSICHT_TITEL } from "@/lib/ansicht/bereiche";
import { cn } from "@/lib/cn";

export interface NutzerAnzeige {
  name: string | null;
  email: string;
  rollenBezeichnung: string;
}

function initialen(nutzer: NutzerAnzeige): string {
  const quelle = nutzer.name?.trim() || nutzer.email;
  const teile = quelle.split(/[\s@._-]+/).filter(Boolean);
  return ((teile[0]?.[0] ?? "") + (teile[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Nutzer-Menü am Fuß der Seitenleiste mit Ansicht, Konto und Abmelden. */
export function NutzerMenue({ nutzer, abmelden }: { nutzer: NutzerAnzeige; abmelden: () => Promise<void> }) {
  const [offen, setOffen] = useState(false);
  const { ansicht } = usePersoenlich();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!offen) return;
    function aussen(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOffen(false);
    }
    function taste(e: KeyboardEvent) {
      if (e.key === "Escape") setOffen(false);
    }
    document.addEventListener("mousedown", aussen);
    document.addEventListener("keydown", taste);
    return () => {
      document.removeEventListener("mousedown", aussen);
      document.removeEventListener("keydown", taste);
    };
  }, [offen]);

  return (
    <div ref={ref} className="relative">
      {offen && (
        <div
          role="menu"
          className="absolute right-0 bottom-full left-0 mb-2 overflow-hidden rounded-xl border border-rand bg-flaeche shadow-lg"
        >
          <div className="border-b border-rand px-3 py-2.5">
            <p className="truncate text-sm font-medium">{nutzer.name ?? nutzer.email}</p>
            <p className="truncate text-xs text-gedaempft">{nutzer.email}</p>
            <Abzeichen ton="akzent" className="mt-2">
              {nutzer.rollenBezeichnung}
            </Abzeichen>
          </div>
          <div className="border-b border-rand px-3 py-2.5">
            <p className="mb-1.5 text-xs font-medium text-gedaempft">Ansicht</p>
            <AnsichtWahl />
          </div>
          <Link
            href="/konto"
            role="menuitem"
            onClick={() => setOffen(false)}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-text hover:bg-flaeche-2"
          >
            <UserCog className="size-4 text-gedaempft" aria-hidden />
            Konto und persönliche Einstellungen
          </Link>
          <form action={abmelden}>
            <button
              type="submit"
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-text hover:bg-flaeche-2"
            >
              <LogOut className="size-4 text-gedaempft" aria-hidden />
              Abmelden
            </button>
          </form>
        </div>
      )}
      <button
        {...NACHHOLEN}
        type="button"
        aria-haspopup="menu"
        aria-expanded={offen}
        onClick={() => setOffen((o) => !o)}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-flaeche-2",
          offen && "bg-flaeche-2",
        )}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-akzent-weich text-xs font-semibold text-akzent-weich-text">
          {initialen(nutzer)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{nutzer.name ?? nutzer.email}</span>
          <span className="block truncate text-xs text-gedaempft">
            {ansicht !== "BEIDES" && `Ansicht ${ANSICHT_TITEL[ansicht]} · `}
            {nutzer.rollenBezeichnung}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-gedaempft" aria-hidden />
      </button>
    </div>
  );
}
