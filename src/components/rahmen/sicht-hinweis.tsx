"use client";

// Paket „schnell“: Hinweis für Personen mit eingeschränkter Sicht auf der Übersicht – ohne zu verraten, was es sonst
// gibt. „Ausblenden“ merkt sich der Browser (localStorage, wie beim Installationshinweis).

import { Eye, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const SCHLUESSEL = "immo-sicht-hinweis";

/** Der Speicher meldet keine Änderungen an; gelesen wird beim Rendern. */
const keinAbo = () => () => {};

function weggeklickt(): boolean {
  try {
    return localStorage.getItem(SCHLUESSEL) === "aus";
  } catch {
    return false;
  }
}

export function SichtHinweis({ className }: { className?: string }) {
  // Erst im Browser lesen; Server und Hydration zeigen nichts.
  const gespeichert = useSyncExternalStore(keinAbo, weggeklickt, () => true);
  const [jetztWeg, setJetztWeg] = useState(false);
  if (gespeichert || jetztWeg) return null;

  const ausblenden = () => {
    try {
      localStorage.setItem(SCHLUESSEL, "aus");
    } catch {
      // ohne Speicher nur für diesen Aufruf ausblenden
    }
    setJetztWeg(true);
  };

  return (
    <aside aria-label="Ihre Sicht" className={`flex items-center gap-3 rounded-xl border border-rand bg-flaeche px-4 py-3 text-sm shadow-karte ${className ?? ""}`}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-akzent-weich text-akzent-weich-text">
        <Eye className="size-4" aria-hidden />
      </span>
      <p className="min-w-0 flex-1">Sie sehen Ihre eigenen und die für Sie freigegebenen Objekte.</p>
      <Button variante="geist" groesse="icon" aria-label="Hinweis ausblenden" title="Ausblenden" onClick={ausblenden}>
        <X aria-hidden />
      </Button>
    </aside>
  );
}
