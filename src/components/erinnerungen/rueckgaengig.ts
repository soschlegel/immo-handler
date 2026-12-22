"use client";

// „Rückgängig machen“ nach „Gelesen“ und „Alle gelesen“ (Paket „einstieg“): Rückmeldung mit Knopf, 10 Sekunden.

import { markiereUngelesenAktion } from "@/app/(app)/was-steht-an/aktionen";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";

export function zeigeGelesenMitRueckgaengig(text: string, ids: readonly string[] | undefined) {
  if (!ids || ids.length === 0) {
    zeigeRueckmeldung(text);
    return;
  }
  zeigeRueckmeldung(text, {
    aktion: {
      text: "Rückgängig machen",
      ausfuehren: async () => {
        const e = await markiereUngelesenAktion([...ids]);
        zeigeRueckmeldung(e.status === "ok" ? "Wieder ungelesen" : "Das hat nicht geklappt. Bitte erneut versuchen.");
      },
    },
  });
}
