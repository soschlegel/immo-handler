"use client";

// Hinweis über Seiten, die in der gewählten Ansicht ausgeblendet sind (Paket „ansicht“): Links, Suche und Lesezeichen führen weiter
// dorthin, die Seite erscheint ganz normal. Der Knopf stellt auf „Beides“ um.

import { EyeOff } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ANSICHT_TITEL, bereichDerAdresse, zeigt } from "@/lib/ansicht/bereiche";
import { useAnsichtWechsel } from "./ansicht-wahl";

export function AnsichtHinweis() {
  const bereich = bereichDerAdresse(usePathname(), useSearchParams());
  const { ansicht, laeuft, wechsle } = useAnsichtWechsel();
  if (!bereich || zeigt(ansicht, bereich)) return null;
  return (
    <aside aria-label="Ansicht" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-rand bg-flaeche-2/60 px-3 py-2 text-sm text-gedaempft">
      <EyeOff className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0">Dieser Bereich ist in Ihrer Ansicht „{ANSICHT_TITEL[ansicht]}“ ausgeblendet.</span>
      <Button variante="sekundaer" groesse="klein" disabled={laeuft} onClick={() => wechsle("BEIDES")}>
        Beides anzeigen
      </Button>
    </aside>
  );
}
